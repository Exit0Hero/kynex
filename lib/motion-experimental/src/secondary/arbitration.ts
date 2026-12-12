/**
 * Veto-only arbitration between the primary pose (MediaPipe) and one secondary observation.
 *
 * What a secondary model may do:
 *   - confirm a primary joint ("confirmed"), or
 *   - dispute it ("disputed"): the joint is then marked NOT OBSERVED (visibility 0, image and world) for as long as
 *     the veto is fresh and the joint has not moved since the analysed frame.
 * What it may never do: move a coordinate, average models, supply depth (secondary z is NaN and never read), fill in a
 * joint the primary did not observe, or act when it is not independent of the primary (same model family), stale,
 * from another aspect ratio, or not unambiguously the same person.
 *
 * All comparisons are in the image plane of the frame the secondary analysed (its source frame), in torso lengths.
 * 2D image coordinates are never mixed with the primary's estimated 3D world coordinates.
 *
 * Joint-centre definitions differ between models (COCO vs MediaPipe hips especially), so tolerances are generous:
 * a veto means gross disagreement, not a few centimetres.
 */
import type { Point3, PoseFrame } from "../types.ts";
import { COCO_TO_MEDIAPIPE } from "./adapters.ts";
import { PROFILES, type SecondaryKind } from "./orchestrator.ts";

export interface SecondarySample {
  kind: SecondaryKind;
  /** The primary frame the secondary model analysed (same image), as the primary saw it. */
  source: PoseFrame;
  /** Every person the secondary model found, MediaPipe-33 indexed, 2D (z NaN). */
  candidates: readonly Point3[][];
}

export type JointVerdict = "confirmed" | "disputed" | "not-compared";
export type ArbitrationStatus = "applied" | "stale" | "ambiguous" | "no-subject" | "not-independent" | "no-geometry";

export interface Arbitration {
  status: ArbitrationStatus;
  /** Per compared MediaPipe index. */
  verdicts: Map<number, JointVerdict>;
  compared: number;
  disputed: number;
}

/** Freshness of a secondary sample relative to the frame it is applied to. */
export const MAX_AGE_MS = 250;
/** A joint that moved more than this (torso lengths) since the analysed frame is not judged by that analysis. */
export const MOVED = 0.06;
/** Disagreement beyond this (torso lengths) is a dispute. Hips wider: COCO and MediaPipe hip centres differ. */
export const DISPUTE: Record<number, number> = { 23: 0.35, 24: 0.35 };
export const DISPUTE_DEFAULT = 0.25;
/** Primary and secondary must both be at least this confident for a joint to be compared. */
export const MIN_SCORE = 0.5;
const ANCHORS = [11, 12, 23, 24];

const finite = (p: Point3 | undefined): p is Point3 => !!p && Number.isFinite(p.x) && Number.isFinite(p.y);
const seen = (p: Point3 | undefined) => finite(p) && (p.visibility ?? 1) >= MIN_SCORE;

function torso(f: PoseFrame): number | null {
  const [a, b, c, d] = ANCHORS.map((i) => f.image[i]);
  if (![a, b, c, d].every(seen)) return null;
  const ax = f.aspect || 1;
  const t = Math.hypot(((a!.x + b!.x - c!.x - d!.x) / 2) * ax, (a!.y + b!.y - c!.y - d!.y) / 2);
  return t > 0.02 ? t : null;
}

const dist = (a: Point3, b: Point3, ax: number) => Math.hypot((a.x - b.x) * ax, a.y - b.y);

/** Compare a sample against its own source frame (no transfer in time). */
export function judge(sample: SecondarySample): Arbitration {
  const verdicts = new Map<number, JointVerdict>();
  const none = (status: ArbitrationStatus): Arbitration => ({ status, verdicts, compared: 0, disputed: 0 });
  if (!PROFILES[sample.kind]?.independent) return none("not-independent");
  const s = sample.source, scale = torso(s), ax = s.aspect || 1;
  if (!scale) return none("no-geometry");
  // The same person: shoulders and hips within 0.3 torso lengths of the primary's; exactly one such candidate.
  const matches = sample.candidates.filter((c) => [11, 12].every((i) => seen(c[i]) && dist(c[i]!, s.image[i]!, ax) <= 0.3 * scale)
    && [23, 24].every((i) => !seen(c[i]) || dist(c[i]!, s.image[i]!, ax) <= 0.45 * scale));
  if (matches.length === 0) return none("no-subject");
  if (matches.length > 1) return none("ambiguous");
  const cand = matches[0]!;
  let compared = 0, disputed = 0;
  for (const i of COCO_TO_MEDIAPIPE) {
    const p = s.image[i], q = cand[i];
    if (!seen(p) || !seen(q)) continue;
    compared++;
    const tol = DISPUTE[i] ?? DISPUTE_DEFAULT;
    if (dist(p!, q!, ax) / scale > tol) { verdicts.set(i, "disputed"); disputed++; }
    else verdicts.set(i, "confirmed");
  }
  return { status: "applied", verdicts, compared, disputed };
}

/**
 * Applies a judged sample to a later primary frame. Returns the frame with disputed, still-applicable joints marked not
 * observed; everything else untouched. Stale samples, other aspect ratios and moved joints are not applied.
 */
export function applyVeto(current: PoseFrame, sample: SecondarySample, judged: Arbitration): { frame: PoseFrame; vetoed: number[]; status: ArbitrationStatus } {
  if (judged.status !== "applied") return { frame: current, vetoed: [], status: judged.status };
  const age = current.t - sample.source.t;
  if (!(age >= 0 && age <= MAX_AGE_MS) || Math.abs(current.aspect - sample.source.aspect) > 0.01) return { frame: current, vetoed: [], status: "stale" };
  const scale = torso(sample.source)!;
  const ax = current.aspect || 1;
  const vetoed: number[] = [];
  for (const [i, v] of judged.verdicts) {
    if (v !== "disputed") continue;
    const now = current.image[i], then = sample.source.image[i];
    if (!finite(now) || !finite(then) || dist(now, then, ax) / scale > MOVED) continue;
    vetoed.push(i);
  }
  if (!vetoed.length) return { frame: current, vetoed, status: "applied" };
  const hide = new Set(vetoed);
  const mark = (pts: Point3[]) => pts.map((p, i) => (hide.has(i) ? { ...p, visibility: 0 } : p));
  return { frame: { ...current, image: mark(current.image), world: mark(current.world) }, vetoed, status: "applied" };
}
