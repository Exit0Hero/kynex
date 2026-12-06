import { getDb, schema } from "@kynex/db";
import type { AiMemoryLayer, AiSource, AiVerification } from "@kynex/db";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";

const { aiMemories } = schema;

/**
 * Longitudinal memory store: controlled write, retrieval, correction and erasure.
 *
 * - Every row carries provenance (source + source id + when it happened) and a verification
 *   status; patient words stay `patient-stated` no matter how often they are repeated.
 * - Correction is supersession, never a silent overwrite: a newer fact points the older row at
 *   itself (`superseded_by`), so the contradiction history remains auditable.
 * - Erasure is a real DELETE (the patient's right to be forgotten), scoped to one patient.
 */

export interface MemoryCandidate {
  layer: AiMemoryLayer;
  kind: string;
  text: string;
  detail?: Record<string, unknown>;
  source: AiSource;
  sourceId?: string | null;
  verification: AiVerification;
  /** When this happened in the patient's world. */
  occurredAt: Date;
  /**
   * Stable key inside a layer (e.g. "language" for preferences). When present, a new memory
   * with the same key supersedes the previous active one instead of duplicating it.
   */
  key?: string;
}

export interface MemoryRow {
  id: string;
  layer: AiMemoryLayer;
  kind: string;
  text: string;
  detail: Record<string, unknown>;
  source: AiSource;
  sourceId: string | null;
  verification: AiVerification;
  occurredAt: string;
  recordedAt: string;
}

/** Insert one memory; supersede an older same-key memory when the candidate carries a key. */
export async function remember(patientId: string, clinicId: string, candidate: MemoryCandidate): Promise<string> {
  const { db } = await getDb();
  const [row] = await db
    .insert(aiMemories)
    .values({
      clinicId,
      patientId,
      layer: candidate.layer,
      kind: candidate.kind,
      text: candidate.text,
      detail: { ...(candidate.detail ?? {}), ...(candidate.key ? { key: candidate.key } : {}) },
      source: candidate.source,
      sourceId: candidate.sourceId ?? null,
      verification: candidate.verification,
      occurredAt: candidate.occurredAt,
    })
    .returning({ id: aiMemories.id });
  const id = row!.id;

  if (candidate.key) {
    const older = await db
      .select({ id: aiMemories.id })
      .from(aiMemories)
      .where(
        and(
          eq(aiMemories.patientId, patientId),
          eq(aiMemories.layer, candidate.layer),
          eq(aiMemories.kind, candidate.kind),
          isNull(aiMemories.supersededBy),
          sql`(${aiMemories.detail} ->> 'key') = ${candidate.key}`,
        ),
      );
    for (const old of older) {
      if (old.id === id) continue;
      await db.update(aiMemories).set({ supersededBy: id }).where(eq(aiMemories.id, old.id));
    }
  }
  return id;
}

export interface RetrieveOptions {
  layers?: AiMemoryLayer[];
  /** Newest first overall; default 40. */
  limit?: number;
}

/** Active memories (not superseded), newest first. */
export async function retrieveMemories(patientId: string, options: RetrieveOptions = {}): Promise<MemoryRow[]> {
  const { db } = await getDb();
  const rows = await db
    .select()
    .from(aiMemories)
    .where(
      and(
        eq(aiMemories.patientId, patientId),
        isNull(aiMemories.supersededBy),
        options.layers?.length ? inArray(aiMemories.layer, options.layers) : undefined,
      ),
    )
    .orderBy(desc(aiMemories.recordedAt))
    .limit(options.limit ?? 40);
  return rows.map(toRow);
}

/** Layer-grouped retrieval for the prompt builder, respecting the same active-only rule. */
export async function memoriesByLayer(patientId: string): Promise<Record<string, MemoryRow[]>> {
  const all = await retrieveMemories(patientId, { limit: 100 });
  const out: Record<string, MemoryRow[]> = {};
  for (const row of all) (out[row.layer] ??= []).push(row);
  for (const list of Object.values(out)) list.reverse(); // chronological inside each layer
  return out;
}

/** The patient's erasure right: every memory row for this patient is really deleted. */
export async function eraseMemories(patientId: string): Promise<number> {
  const { db } = await getDb();
  const rows = await db.delete(aiMemories).where(eq(aiMemories.patientId, patientId)).returning({ id: aiMemories.id });
  return rows.length;
}

/** Erase a subset by kind prefix, e.g. "barrier." — used when a patient corrects a barrier. */
export async function eraseMemoriesByKind(patientId: string, kindPrefix: string): Promise<number> {
  const { db } = await getDb();
  const rows = await db
    .delete(aiMemories)
    .where(and(eq(aiMemories.patientId, patientId), sql`${aiMemories.kind} LIKE ${kindPrefix + "%"}`))
    .returning({ id: aiMemories.id });
  return rows.length;
}

/** Chronological recovery-timeline events (pain, function, adherence notes), oldest first. */
export async function recoveryTimeline(patientId: string, limit = 30): Promise<MemoryRow[]> {
  const { db } = await getDb();
  const rows = await db
    .select()
    .from(aiMemories)
    .where(and(eq(aiMemories.patientId, patientId), eq(aiMemories.layer, "timeline"), isNull(aiMemories.supersededBy)))
    .orderBy(asc(aiMemories.occurredAt))
    .limit(limit);
  return rows.map(toRow);
}

function toRow(row: typeof aiMemories.$inferSelect): MemoryRow {
  return {
    id: row.id,
    layer: row.layer,
    kind: row.kind,
    text: row.text,
    detail: row.detail as Record<string, unknown>,
    source: row.source,
    sourceId: row.sourceId,
    verification: row.verification,
    occurredAt: row.occurredAt.toISOString(),
    recordedAt: row.recordedAt.toISOString(),
  };
}
