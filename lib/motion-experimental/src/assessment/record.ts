/**
 * Weekly assessment engine: immutable baseline and weekly records. Each record is deep-frozen and carries a SHA-256 hash
 * of its content plus the previous record's hash, so any change to any record, or to their order, is detectable.
 * Numbers, versions and quality flags only: no landmarks, no images, no names.
 */
import { canonical, deepFreeze, sha256 } from "./hash.ts";
import type { Calibration } from "./calibration.ts";
import type { SideSummary } from "./measure.ts";

export const RECORD_SCHEMA = "kynex.assessment/1";

export interface RecordContent {
  kind: "baseline" | "weekly";
  /** 0 for the baseline, then the week number. */
  week: number;
  /** Supplied by the caller (ISO 8601); the engine reads no clock. */
  createdAt: string;
  exerciseId: string;
  protocolId: string;
  protocolHash: string;
  engineVersion: string;
  calibration: Pick<Calibration, "accepted" | "reasons" | "sides" | "turnDeg" | "view" | "shoulderToTorso">;
  summaries: SideSummary[];
  evidence: { tier: "SIMULATED" | "RECORDED VIDEO" | "PHYSICAL" | "CLINICAL"; clinicallyValidated: false };
  /** Sprint 3 Day 6: pain reported by the person (0-10) before and after; null = not given. Absent on older records. */
  pain?: { before: number | null; after: number | null };
  /** Sprint 3 Day 6: the prescribed limits in force (their version id), null = no limit set. Absent on older records. */
  limitVersionId?: string | null;
}

export interface AssessmentRecord extends RecordContent {
  schema: typeof RECORD_SCHEMA;
  previousHash: string | null;
  hash: string;
}

const body = (r: Omit<AssessmentRecord, "hash">) => canonical(r);

export async function makeRecord(content: RecordContent, previous: AssessmentRecord | null): Promise<AssessmentRecord> {
  if (content.kind === "baseline" && previous) throw new Error("a baseline record starts a chain");
  if (content.kind === "weekly" && !previous) throw new Error("a weekly record needs the chain it extends");
  const draft = { ...structuredClone(content), schema: RECORD_SCHEMA, previousHash: previous?.hash ?? null } as Omit<AssessmentRecord, "hash">;
  return deepFreeze({ ...draft, hash: await sha256(body(draft)) });
}

/** Checks every hash and link, baseline first. */
export async function verifyChain(records: readonly AssessmentRecord[]): Promise<{ ok: boolean; brokenAt?: number; reason?: string }> {
  for (let i = 0; i < records.length; i++) {
    const r = records[i]!;
    const { hash, ...rest } = r;
    if ((await sha256(body(rest))) !== hash) return { ok: false, brokenAt: i, reason: "content does not match its hash" };
    if (i === 0 && (r.kind !== "baseline" || r.previousHash !== null)) return { ok: false, brokenAt: 0, reason: "the chain does not start with a baseline" };
    if (i > 0 && r.previousHash !== records[i - 1]!.hash) return { ok: false, brokenAt: i, reason: "link to the previous record is broken" };
    if (i > 0 && r.exerciseId !== records[0]!.exerciseId) return { ok: false, brokenAt: i, reason: "different exercise in one chain" };
  }
  return { ok: true };
}
