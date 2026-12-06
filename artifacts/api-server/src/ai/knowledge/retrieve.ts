import { getDb, schema } from "@kynex/db";
import { and, eq, or, sql } from "drizzle-orm";
import { cosine, keywordScore, localEmbedder, tokenize } from "./embed.ts";

const { knowledgeChunks, knowledgeDocuments } = schema;

/**
 * Hybrid retrieval over the approved corpus: keyword (BM25-style IDF) blended with hashed
 * vector cosine, one combined score. Only `approved` documents are ever returned — draft or
 * retired content cannot leak into a patient-facing answer, and every hit carries its
 * document id, source and evidence quality for citation.
 */

export interface SearchHit {
  documentId: string;
  title: string;
  source: string;
  url: string | null;
  evidenceQuality: string;
  version: string;
  chunkText: string;
  score: number;
}

export interface SearchOptions {
  clinicId?: string | null;
  limit?: number;
  /** Blend factor for the keyword half (1 = keyword only, 0 = vector only). Default 0.55. */
  keywordWeight?: number;
}

export async function searchKnowledge(query: string, options: SearchOptions = {}): Promise<SearchHit[]> {
  const { db } = await getDb();
  const q = query.trim().slice(0, 500);
  if (!q) return [];

  const rows = await db
    .select({
      documentId: knowledgeDocuments.id,
      title: knowledgeDocuments.title,
      source: knowledgeDocuments.source,
      url: knowledgeDocuments.url,
      evidenceQuality: knowledgeDocuments.evidenceQuality,
      version: knowledgeDocuments.version,
      chunkId: knowledgeChunks.id,
      chunkText: knowledgeChunks.text,
      terms: knowledgeChunks.terms,
      embedding: knowledgeChunks.embedding,
    })
    .from(knowledgeChunks)
    .innerJoin(knowledgeDocuments, eq(knowledgeDocuments.id, knowledgeChunks.documentId))
    .where(
      and(
        eq(knowledgeDocuments.approvalStatus, "approved"),
        // Shared content plus this clinic's own content; never another tenant's.
        options.clinicId
          ? or(sql`${knowledgeDocuments.clinicId} IS NULL`, eq(knowledgeDocuments.clinicId, options.clinicId))
          : sql`${knowledgeDocuments.clinicId} IS NULL`,
      ),
    );
  if (!rows.length) return [];

  // Document frequency over the corpus, for the keyword half.
  const documentFreq = new Map<string, number>();
  for (const row of rows) for (const term of new Set(row.terms)) documentFreq.set(term, (documentFreq.get(term) ?? 0) + 1);
  const corpusSize = new Set(rows.map((r) => r.documentId)).size;

  const queryTerms = tokenize(q);
  const queryVector = localEmbedder.embed(q);
  const keywordWeight = options.keywordWeight ?? 0.55;

  const scored = rows.map((row) => {
    const kw = keywordScore(queryTerms, row.terms, documentFreq, corpusSize);
    const sem = cosine(queryVector, row.embedding);
    return {
      documentId: row.documentId,
      title: row.title,
      source: row.source,
      url: row.url,
      evidenceQuality: row.evidenceQuality,
      version: row.version,
      chunkText: row.chunkText,
      score: keywordWeight * kw + (1 - keywordWeight) * Math.max(0, sem),
    };
  });

  // Keep the best chunk per document so one source can't flood the context, then top N.
  const bestPerDoc = new Map<string, SearchHit>();
  for (const hit of scored.sort((a, b) => b.score - a.score)) {
    const existing = bestPerDoc.get(hit.documentId);
    if (!existing || hit.score > existing.score) bestPerDoc.set(hit.documentId, hit);
  }
  return [...bestPerDoc.values()]
    .filter((h) => h.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, options.limit ?? 3);
}
