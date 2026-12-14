import { getDb, schema } from "@kynex/db";
import type { AiApprovalStatus, AiEvidenceQuality } from "@kynex/db";
import { eq, sql } from "drizzle-orm";
import { localEmbedder, tokenize } from "./embed.ts";

const { knowledgeChunks, knowledgeDocuments } = schema;

/**
 * Document ingestion for the clinical knowledge base: markdown with YAML-ish front matter in,
 * versioned documents + searchable chunks out. Every parse problem is reported by name so a
 * bad file can never sneak into the corpus half-ingested.
 *
 * Patient-facing answers may only cite `approved` documents; `draft` content exists for review
 * and is invisible to retrieval until a clinician approves it.
 */

export interface ParsedDocument {
  source: string;
  title: string;
  url: string | null;
  evidenceQuality: AiEvidenceQuality;
  approvalStatus: AiApprovalStatus;
  version: string;
  reviewedAt: string | null;
  content: string;
}

const EVIDENCE_QUALITIES = ["high", "moderate", "low", "expert-consensus", "kynex-authored"] as const;
const APPROVAL_STATUSES = ["draft", "approved", "retired"] as const;

/** Parse `--- front matter --- body`. Returns a list of problems instead of throwing. */
export function parseDocument(raw: string): { doc?: ParsedDocument; errors: string[] } {
  const errors: string[] = [];
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { errors: ["missing front matter (expected --- key: value --- block)"] };
  const meta: Record<string, string> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    const i = line.indexOf(":");
    if (i < 0) continue;
    meta[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, "");
  }
  const require = (key: string) => {
    const v = meta[key];
    if (!v) errors.push(`missing "${key}"`);
    return v ?? "";
  };
  const source = require("source");
  const title = require("title");
  const evidenceQuality = require("evidence-quality") as AiEvidenceQuality;
  const approvalStatus = (meta["approval-status"] ?? "draft") as AiApprovalStatus;
  if (evidenceQuality && !(EVIDENCE_QUALITIES as readonly string[]).includes(evidenceQuality)) {
    errors.push(`unknown evidence-quality "${evidenceQuality}" (expected one of ${EVIDENCE_QUALITIES.join(", ")})`);
  }
  if (!(APPROVAL_STATUSES as readonly string[]).includes(approvalStatus)) {
    errors.push(`unknown approval-status "${approvalStatus}" (expected one of ${APPROVAL_STATUSES.join(", ")})`);
  }
  const content = match[2]!.trim();
  if (!content) errors.push("empty body");
  if (errors.length) return { errors };
  return {
    doc: {
      source,
      title,
      url: meta["url"] || null,
      evidenceQuality,
      approvalStatus,
      version: meta["version"] || "1.0",
      reviewedAt: meta["reviewed-at"] || null,
      content,
    },
    errors: [],
  };
}

/** Split the body into retrievable chunks: heading sections, capped at ~700 characters. */
export function chunkText(body: string): string[] {
  const sections = body.split(/\n(?=#{1,3} )/);
  const chunks: string[] = [];
  for (const section of sections) {
    const text = section.trim();
    if (!text) continue;
    if (text.length <= 700) {
      chunks.push(text);
      continue;
    }
    const paragraphs = text.split(/\n\s*\n/);
    let buffer = "";
    for (const p of paragraphs) {
      if ((buffer + "\n\n" + p).trim().length > 700 && buffer) {
        chunks.push(buffer.trim());
        buffer = p;
      } else {
        buffer = buffer ? `${buffer}\n\n${p}` : p;
      }
    }
    if (buffer.trim()) chunks.push(buffer.trim());
  }
  return chunks;
}

/**
 * Store or replace a document (same source + title + version) and rebuild its chunks.
 * Re-ingesting the same version is idempotent, so start-up seeding is safe to re-run.
 */
export async function ingestDocument(doc: ParsedDocument, opts: { clinicId?: string | null } = {}): Promise<{ documentId: string; chunks: number }> {
  const { db } = await getDb();
  const [row] = await db
    .insert(knowledgeDocuments)
    .values({
      clinicId: opts.clinicId ?? null,
      source: doc.source,
      title: doc.title,
      url: doc.url,
      evidenceQuality: doc.evidenceQuality,
      approvalStatus: doc.approvalStatus,
      version: doc.version,
      reviewedAt: doc.reviewedAt,
      content: doc.content,
    })
    .onConflictDoUpdate({
      target: [knowledgeDocuments.source, knowledgeDocuments.title, knowledgeDocuments.version],
      set: {
        url: doc.url,
        evidenceQuality: doc.evidenceQuality,
        // A clinician's decision outlives a re-ingest: unchanged wording keeps whatever
        // status and review date the row already has, changed wording goes back to `draft`
        // for re-review (the front matter's status is honoured on first insert only).
        // Without this a code re-seed would silently re-approve content a clinician retired
        // — or attach a review date to wording nobody approved (C2).
        approvalStatus: sql`CASE WHEN ${knowledgeDocuments.content} = ${doc.content} THEN ${knowledgeDocuments.approvalStatus} ELSE 'draft'::text END`,
        reviewedAt: sql`CASE WHEN ${knowledgeDocuments.content} = ${doc.content} THEN ${knowledgeDocuments.reviewedAt} ELSE NULL END`,
        content: doc.content,
        updatedAt: new Date(),
      },
    })
    .returning({ id: knowledgeDocuments.id });
  const documentId = row!.id;

  await db.delete(knowledgeChunks).where(eq(knowledgeChunks.documentId, documentId));
  const chunks = chunkText(doc.content);
  if (chunks.length) {
    await db.insert(knowledgeChunks).values(
      chunks.map((text, idx) => ({
        documentId,
        idx,
        text,
        terms: [...new Set(tokenize(text))],
        embedding: localEmbedder.embed(text),
      })),
    );
  }
  return { documentId, chunks: chunks.length };
}

/** Ingest one markdown file's raw contents. Returns problems instead of throwing. */
export async function ingestRaw(raw: string, opts: { clinicId?: string | null } = {}): Promise<{ documentId?: string; chunks: number; errors: string[] }> {
  const { doc, errors } = parseDocument(raw);
  if (!doc) return { chunks: 0, errors };
  const { documentId, chunks } = await ingestDocument(doc, opts);
  return { documentId, chunks, errors: [] };
}

/** How many approved documents the corpus holds (shown on the status page). */
export async function knowledgeCount(): Promise<{ total: number; approved: number }> {
  const { db } = await getDb();
  const rows = await db
    .select({ approvalStatus: knowledgeDocuments.approvalStatus, n: sql<number>`count(*)::int` })
    .from(knowledgeDocuments)
    .groupBy(knowledgeDocuments.approvalStatus);
  const total = rows.reduce((a, r) => a + Number(r.n), 0);
  const approved = rows.filter((r) => r.approvalStatus === "approved").reduce((a, r) => a + Number(r.n), 0);
  return { total, approved };
}
