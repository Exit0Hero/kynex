// Human event annotation format (23 Dec 2026). One clip -> SequenceLabels (bench/src/labels.ts) with
// source "human-annotator", accepted by bench/src/recorded-events.ts scoreRecorded() and bench/camera/score-events.ts.
// Shared by annotate.html (in the browser) and the node tools (merge, agreement, tests).

export const KINDS = ["full", "partial", "none"];
export const SIDES = ["left", "right", null];

/** Problems with one clip's annotation, as plain sentences; [] when valid. durationMs is the video's length. */
export function problems(a, durationMs) {
  const out = [];
  if (!a || typeof a !== "object") return ["not an annotation object"];
  if (typeof a.clipId !== "string" || !a.clipId) out.push("clipId missing");
  if (typeof a.exercise !== "string" || !a.exercise) out.push("exercise missing");
  if (a.source !== "human-annotator") out.push('source must be "human-annotator"');
  if (typeof a.annotator !== "string" || !a.annotator.trim()) out.push("annotator initials missing");
  if (!Array.isArray(a.reps)) out.push("reps must be a list");
  const ok = (v) => Number.isFinite(v) && v >= 0 && (!Number.isFinite(durationMs) || v <= durationMs);
  (a.reps ?? []).forEach((r, i) => {
    const n = `rep ${i + 1}`;
    if (!KINDS.includes(r.kind)) out.push(`${n}: kind must be full, partial or none`);
    if (!SIDES.includes(r.side ?? null)) out.push(`${n}: side must be left, right or both`);
    if (![r.startMs, r.peakMs, r.endMs].every(ok)) out.push(`${n}: start, peak and end must be inside the video`);
    else if (!(r.startMs <= r.peakMs && r.peakMs <= r.endMs)) out.push(`${n}: needs start <= peak <= end`);
  });
  const sorted = [...(a.reps ?? [])].filter((r) => Number.isFinite(r.startMs)).sort((x, y) => x.startMs - y.startMs);
  for (let i = 1; i < sorted.length; i++) if (sorted[i].startMs < sorted[i - 1].endMs) out.push(`reps overlap near ${(sorted[i].startMs / 1000).toFixed(2)} s`);
  (a.stationary ?? []).forEach((s, i) => { if (!ok(s.startMs) || !ok(s.endMs) || s.startMs > s.endMs) out.push(`still period ${i + 1}: invalid`); });
  return out;
}

/** The SequenceLabels object the scorer reads (extra fields kept for provenance). */
export function toSequenceLabels(a) {
  const r = (v) => Math.round(v);
  return {
    exercise: a.exercise,
    source: "human-annotator",
    annotator: a.annotator.trim(),
    annotatedAt: a.annotatedAt ?? null,
    video: a.video ?? null,
    durationMs: a.durationMs ?? null,
    reps: [...a.reps].sort((x, y) => x.startMs - y.startMs).map((x) => ({ kind: x.kind, startMs: r(x.startMs), peakMs: r(x.peakMs), endMs: r(x.endMs), side: x.side ?? null, ...(x.note ? { note: x.note } : {}) })),
    stationary: (a.stationary ?? []).map((s) => ({ startMs: r(s.startMs), endMs: r(s.endMs) })),
  };
}

/** Merge per-clip exports ({ [clipId]: SequenceLabels }) into one object; a clip annotated twice by the same person
 * keeps the newest export. Returns { merged, conflicts } where conflicts lists clips annotated by different people
 * (keep those apart for agreement; pass one annotator's set to the scorer). */
export function mergeExports(exports, annotator = null) {
  const merged = {}, conflicts = [];
  for (const e of exports) for (const [id, lab] of Object.entries(e)) {
    if (annotator && lab.annotator !== annotator) continue;
    const old = merged[id];
    if (!old) { merged[id] = lab; continue; }
    if (old.annotator !== lab.annotator) { conflicts.push(id); continue; }
    if ((lab.annotatedAt ?? "") >= (old.annotatedAt ?? "")) merged[id] = lab;
  }
  return { merged, conflicts };
}

/** Agreement between two annotators on one clip: counted reps (kind != none) each, and for reps matched by peak
 * (one-to-one, nearest peak within toleranceMs) the absolute start/peak/end differences. */
export function agreement(a, b, toleranceMs = 500) {
  const real = (x) => x.reps.filter((r) => r.kind !== "none");
  const A = real(a), B = real(b), used = new Set(), pairs = [];
  for (const r of A) {
    let best = null;
    B.forEach((s, j) => { if (!used.has(j) && Math.abs(s.peakMs - r.peakMs) <= toleranceMs && (best === null || Math.abs(s.peakMs - r.peakMs) < Math.abs(B[best].peakMs - r.peakMs))) best = j; });
    if (best !== null) { used.add(best); pairs.push([r, B[best]]); }
  }
  const d = (k) => pairs.map(([x, y]) => Math.abs(x[k] - y[k]));
  return { countA: A.length, countB: B.length, matched: pairs.length, kindAgree: pairs.filter(([x, y]) => x.kind === y.kind).length, startDiffMs: d("startMs"), peakDiffMs: d("peakMs"), endDiffMs: d("endMs") };
}
