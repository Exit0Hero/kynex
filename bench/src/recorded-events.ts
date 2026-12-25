import type { SequenceLabels } from "./labels.ts";
import type { PredRep } from "./pipeline.ts";
import { matchReps } from "./score.ts";

export interface RecordedClip {
  id: string;
  exercise: string;
  split: string;
  placed: boolean;
  durationMs: number;
  predictions: PredRep[];
  excludedReason?: string;
  referenceCount?: number;
}

/** Use the same one-to-one matching policy as the synthetic benchmark.
 * Require an explicit human annotation even for a negative clip (reps=[]). */
export function scoreRecorded(clips: RecordedClip[], annotations: Record<string, SequenceLabels>) {
  if (new Set(clips.map(c => c.id)).size !== clips.length) throw Error("Duplicate clip IDs");
  const scored = clips.filter(c => !c.excludedReason);
  const ids = new Set(scored.map(c => c.id));
  if (!ids.size || Object.keys(annotations).length !== ids.size ||
      Object.keys(annotations).some(id => !ids.has(id))) throw Error("Clip and annotation IDs must match exactly");
  return scored.map(c => {
    const ref = annotations[c.id];
    if (!ref || ref.exercise !== c.exercise || ref.source !== "human-annotator" ||
        !Array.isArray(ref.reps) || !Array.isArray(c.predictions) || typeof c.placed !== "boolean" ||
        !Number.isFinite(c.durationMs) || c.durationMs <= 0) throw Error("Invalid recording or annotation for " + c.id);
    const valid = (start: number, end: number) => Number.isFinite(start) && Number.isFinite(end) &&
      start >= 0 && start <= end && end <= c.durationMs;
    for (const l of ref.reps) {
      if (![null, "left", "right"].includes(l.side) || !valid(l.startMs, l.endMs) || !Number.isFinite(l.peakMs) || l.peakMs < l.startMs ||
          l.peakMs > l.endMs || !["full", "partial", "none"].includes(l.kind))
        throw Error("Invalid label in " + c.id);
    }
    for (const p of c.predictions) {
      if (![null, "left", "right"].includes(p.side) || !valid(p.startMs, p.endMs) || typeof p.full !== "boolean") throw Error("Invalid prediction in " + c.id);
    }
    const { pairs, unmatched, missed } = matchReps(c.predictions, ref.reps);
    const hits = pairs.filter(([, l]) => l.kind !== "none");
    return {
      id: c.id, split: c.split, placed: c.placed, tp: hits.length,
      fp: unmatched.length + pairs.length - hits.length, fn: missed.filter(l => l.kind !== "none").length,
      sideChecked: hits.filter(([, l]) => l.side !== null).length,
      wrongSide: hits.filter(([p, l]) => l.side !== null && p.side !== l.side).length,
      wrongClass: hits.filter(([p, l]) => p.full !== (l.kind === "full")).length,
      negative: ref.reps.every(l => l.kind === "none"),
    };
  });
}
