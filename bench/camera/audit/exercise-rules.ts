// Dumps every exercise's counting rule from the engine itself (lib/motion-experimental), so the audit table can never
// drift from the code. No thresholds are set here. Usage: node bench/camera/audit/exercise-rules.ts [--json]
import { EXERCISES } from "../../../lib/motion-experimental/src/exercises/index.ts";
import { videoMovedExercises } from "../../../lib/motion-experimental/src/exercises/video-moved.ts";
import { LM } from "../../../lib/motion-experimental/src/landmarks.ts";
const LANDMARK_NAMES: string[] = []; for (const [k, v] of Object.entries(LM)) LANDMARK_NAMES[v as number] = k;

const inactive = new Set(videoMovedExercises.map((e) => e.id));
const at = (rest: number, target: number, p: number) => Math.round((rest + (target - rest) * p) * 10) / 10;
const names = (ids: number[]) => [...new Set(ids.map((i) => (LANDMARK_NAMES as readonly string[])[i] ?? String(i)))].join(", ");
const rows = EXERCISES.map((e) => {
  const r = e.reps, h = e.hold;
  const enter = r?.enter ?? 0.35, partial = r?.partial ?? 0.5, full = r?.full ?? 0.85;
  return {
    id: e.id, name: e.name.en, active: !inactive.has(e.id), kind: e.kind, view: e.view, laterality: e.laterality,
    metric: `${e.metric.label} (${e.metric.unit})`,
    landmarks: names([...e.required("left"), ...(e.laterality === "bilateral" ? [] : e.required("right"))]),
    rest: r?.rest ?? null, target: r?.target ?? null,
    attemptAt: r ? at(r.rest, r.target, enter) : null, attemptFrac: r ? enter : null,
    partialAt: r ? at(r.rest, r.target, partial) : null, partialFrac: r ? partial : null,
    countAt: r ? at(r.rest, r.target, full) : null, countFrac: r ? full : null,
    holdMs: r?.holdMs ?? 0, minRepMs: r?.minRepMs ?? 500,
    hold: h ? `${h.comparator === "gte" ? ">=" : "<="} ${h.threshold} for ${h.targetSeconds} s` : null,
    guards: [r?.corroborate ? "corroborated" : null, (r as { constant?: unknown } | undefined)?.constant ? "constant-check" : null, r?.trackedCycle ? "tracked-cycle" : null, r?.plantedFeet ? `planted-feet ${r.plantedFeet}` : null, r?.restAdapt ? `rest-adapt ${r.restAdapt}` : null].filter(Boolean).join(", "),
    faults: e.faults.map((f) => `${f.id} (${f.severity}${f.measure ? `, rise ${f.rise}` : ""})`).join("; ") || "none",
    secondary: (e.secondary ?? []).map((s) => (s as { id?: string; label?: string }).id ?? (s as { label?: string }).label).join(", "),
    dose: `${e.dose.sets} x ${e.dose.reps ?? `${e.dose.holdSeconds} s`}`,
    calibration: e.calibration,
    reference: e.reference ? `${e.reference.value}: ${e.reference.note}` : "",
  };
});
if (process.argv.includes("--json")) console.log(JSON.stringify(rows, null, 1));
else for (const x of rows) console.log(JSON.stringify(x));
