import { getDb, schema } from "@kynex/db";
import type { AiMemoryLayer, AiSource, AiVerification } from "@kynex/db";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { CONSENT_VERSION } from "../../auth/consent.ts";

const { aiConversations, aiMemories, aiMessages, consents } = schema;

/**
 * Longitudinal memory store: controlled write, retrieval, correction and erasure.
 *
 * - Every row carries provenance (source + source id + when it happened) and a verification
 *   status; patient words stay `patient-stated` no matter how often they are repeated.
 * - Correction is supersession, never a silent overwrite: a newer fact points the older row at
 *   itself (`superseded_by`), so the contradiction history remains auditable.
 * - Erasure is a real DELETE (the patient's right to be forgotten), scoped to one patient.
 * - Reads AND writes are gated on the health_details consent: withdrawing it makes the store
 *   return nothing, so the assistant and the clinician's briefing stop seeing what was
 *   remembered, not just stop adding to it.
 */

/**
 * The health_details consent gates anything that outlives the current thread. Lives here (not
 * in chat.ts) so every read path can check it without an import cycle back into the pipeline.
 */
export async function memoryConsented(userId: string): Promise<boolean> {
  const { db } = await getDb();
  const rows = await db
    .select({ purpose: consents.purpose })
    .from(consents)
    .where(and(eq(consents.userId, userId), eq(consents.version, CONSENT_VERSION)));
  return rows.some((r) => r.purpose === "health_details");
}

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

/** Insert one memory; supersede an older same-key memory when the candidate carries a key.
 * Returns the new row's id, or null when the patient's consent does not allow storing it. */
export async function remember(patientId: string, clinicId: string, candidate: MemoryCandidate): Promise<string | null> {
  if (!(await memoryConsented(patientId))) return null;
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

/** Active memories (not superseded), newest first. Empty when consent is absent — a
 * withdrawn consent hides what was remembered, it does not merely pause new writing. */
export async function retrieveMemories(patientId: string, options: RetrieveOptions = {}): Promise<MemoryRow[]> {
  if (!(await memoryConsented(patientId))) return [];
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

/**
 * The patient's erasure right. Everything the assistant holds about them goes: the memory
 * rows, the messages and the conversation threads they belong to (a message is the same
 * personal data as the fact extracted from it, so it cannot outlive the erasure).
 *
 * One documented exception: `ai_escalations` rows stay. They are the safety / duty-of-care
 * record — a clinician must not lose an emergency that already happened — they quote at most
 * 120 characters of the patient's words, and only their own clinic's staff can see them.
 * Their `conversation_id` is set null by the foreign key when the thread is deleted.
 */
export async function eraseMemories(patientId: string): Promise<number> {
  const { db } = await getDb();
  const rows = await db.delete(aiMemories).where(eq(aiMemories.patientId, patientId)).returning({ id: aiMemories.id });
  await db.delete(aiMessages).where(eq(aiMessages.patientId, patientId));
  await db.delete(aiConversations).where(eq(aiConversations.patientId, patientId));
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

/** Chronological recovery-timeline events (pain, function, adherence notes), oldest first.
 * Consent-gated like every other read: no consent, no timeline. */
export async function recoveryTimeline(patientId: string, limit = 30): Promise<MemoryRow[]> {
  if (!(await memoryConsented(patientId))) return [];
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
