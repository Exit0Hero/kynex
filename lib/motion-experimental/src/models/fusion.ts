/**
 * Movement Intelligence V1, day 4A: pure anatomical arbitration (experimental; not used by the exercise camera).
 * The primary model's point is kept as the measurement; other models only support it or flag it, by identifier, in
 * the SAME frame, coordinate space and subject. Nothing is averaged, no confidence scores are compared across
 * models, and a missing primary point is never replaced by another model's point.
 * The agreement tolerance is a caller-supplied experimental input with no default (not a validated threshold).
 */
import type { AnatomicalObservation, AnatomicalPoint } from "./anatomy.ts";

/** subjectId null = association unknown: such an observation can never confirm or contradict the primary. */
export interface Tagged { obs: AnatomicalObservation; subjectId: string | null }
export type Agreement = "compatible" | "conflicting" | "approximate" | "primary-only" | "unavailable";
export interface Arbitrated {
  id: string;
  space: AnatomicalPoint["space"];
  agreement: Agreement;
  /** The primary model's point (provenance intact), or null. Its status only ever stays or becomes "uncertain". */
  selected: AnatomicalPoint | null;
  reason?: string;
  support: { modelId: string; distancePx: number; sameDefinition: boolean }[];
}
export interface Rejection { modelId: string; reason: "stale" | "different-subject" | "unknown-subject" | "incompatible-image" | "same-model" }

export function arbitrate(primary: Tagged, others: Tagged[], tolerancePx: number): { points: Arbitrated[]; rejected: Rejection[] } {
  if (!(tolerancePx > 0)) throw new Error("tolerancePx must be given explicitly (experimental)");
  const P = primary.obs, rejected: Rejection[] = [], usable: AnatomicalObservation[] = [];
  for (const { obs, subjectId } of others) {
    const reason: Rejection["reason"] | null = obs.modelId === P.modelId ? "same-model" : obs.frameId !== P.frameId || obs.t !== P.t ? "stale"
      : subjectId === null || primary.subjectId === null ? "unknown-subject" : subjectId !== primary.subjectId ? "different-subject" : obs.imageWidth !== P.imageWidth || obs.imageHeight !== P.imageHeight ? "incompatible-image" : null;
    if (reason) rejected.push({ modelId: obs.modelId, reason }); else usable.push(obs);
  }
  const key = (p: AnatomicalPoint) => `${p.space}|${p.id}`;
  const prim = new Map<string, AnatomicalPoint>();
  for (const p of P.points) if (!prim.has(key(p))) prim.set(key(p), p);
  const keys = new Set([...prim.keys(), ...usable.flatMap((o) => o.points.map(key))]);
  const points: Arbitrated[] = [];
  for (const k of keys) {
    const [space, id] = k.split("|") as [AnatomicalPoint["space"], string];
    const p = prim.get(k) ?? null;
    // Compare only image-plane points; 3D spaces of different models are different frames of reference.
    const cands = usable.flatMap((o) => o.points.filter((q) => key(q) === k && q.status !== "uncertain").slice(0, 1).map((q) => ({ o, q })));
    if (!p) { points.push({ id, space, agreement: "unavailable", selected: null, reason: cands.length ? "primary did not report it; other models are not substituted" : "no model reported it", support: [] }); continue; }
    if (space !== "image-normalized" || !cands.length) { points.push({ id, space, agreement: "primary-only", selected: p, support: [], ...(space !== "image-normalized" && cands.length ? { reason: "3D spaces are not compared across models" } : {}) }); continue; }
    const support = cands.map(({ o, q }) => ({ modelId: o.modelId, distancePx: Math.hypot((p.x - q.x) * P.imageWidth, (p.y - q.y) * P.imageHeight),
      sameDefinition: o.layout === P.layout || (p.correspondence === "native" && q.correspondence === "native") }));
    const same = support.filter((s) => s.sameDefinition);
    if (!same.length) { points.push({ id, space, agreement: "approximate", selected: p, reason: "only differently defined points: neither confirms nor contradicts", support }); continue; }
    const conflict = same.filter((s) => s.distancePx > tolerancePx);
    if (conflict.length) points.push({ id, space, agreement: "conflicting", selected: { ...p, status: p.status === "derived" ? "derived" : "uncertain", reason: `disagrees with ${conflict.map((c) => c.modelId).join(", ")} beyond ${tolerancePx} px` }, support });
    else points.push({ id, space, agreement: "compatible", selected: p, support });
  }
  return { points, rejected };
}
