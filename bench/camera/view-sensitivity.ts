// View sensitivity of every exercise metric (directive engines 5-6, 28 Dec 2026). SYNTHETIC tier: an ideal skeleton
// (orthographic camera, every landmark visible, no perspective, no occlusion, no model error) turned about the vertical
// axis. For each exercise the generator movement that changes its metric most at the exercise's own view is used; the
// table gives how much of that movement the metric still reports at each body turn (100 % = same as at the intended
// view). Real cameras are worse: this is an upper bound on view robustness, not real-world accuracy.
//
//   node bench/camera/view-sensitivity.ts > docs/CAMERA_VIEW_SENSITIVITY.md
//
// The view gate in tracker.ts lets a front-view exercise count up to FRONT_MAX_TURN and a side-view one from
// SIDE_MIN_TURN; the "inside gate" column reports the worst reading the gate still allows.
import { fileURLToPath } from "node:url";
import { EXERCISES } from "../../lib/motion-experimental/src/exercises/index.ts";
import { FRONT_MAX_TURN, SIDE_MIN_TURN } from "../../lib/motion-experimental/src/tracker.ts";
import { videoMovedExercises } from "../../lib/motion-experimental/src/exercises/video-moved.ts";
import type { ExerciseDefinition, PoseFrame } from "../../lib/motion-experimental/src/types.ts";
import { makeFrame, type PoseParams } from "../../lib/motion-experimental/test/synthetic.ts";

const TURNS = [0, 15, 30, 45, 60, 75, 90];
// The movement each exercise actually makes, where the generator can make it (approximations named). Anything else is
// "not covered": the generator's arms move only sideways, the thigh cannot lift, and lying or kneeling poses are absent.
export const MOVES: Record<string, [string, PoseParams]> = {
  "neck-rotation": ["head turn 60 deg", { headYaw: 60 }],
  "shoulder-abduction": ["arm raise sideways 150 deg", { abdL: 150 }],
  "lower-traps-wall-band": ["both arms raised sideways 150 deg (approximation of the Y raise)", { abdL: 150, abdR: 150 }],
  "side-bend": ["trunk sideways 30 deg", { trunkSide: 30 }],
  "forward-bend": ["trunk forward 40 deg", { trunkFwd: 40 }],
  "back-extension": ["trunk backward 20 deg", { trunkFwd: -20 }],
  "corner-stretch": ["trunk forward 30 deg (approximation of leaning into the corner)", { trunkFwd: 30 }],
  squat: ["knee bend 100 deg", { kneeFlex: 100 }],
  "squats-foam-pad": ["knee bend 100 deg", { kneeFlex: 100 }],
  "ball-squats": ["knee bend 100 deg", { kneeFlex: 100 }],
  "sit-to-stand": ["knee bend 90 deg (standing pose; approximation)", { kneeFlex: 90 }],
  "forward-lunge": ["knee bend 100 deg (both legs; approximation)", { kneeFlex: 100 }],
  "calf-raise": ["foot lift 5 cm (whole foot; approximation of a heel raise)", { liftL: 0.05, liftR: 0.05 }],
  "single-leg-stance": ["foot lift 8 cm", { liftL: 0.08 }],
};
const INACTIVE = new Set(videoMovedExercises.map((e) => e.id));

function value(d: ExerciseDefinition, f: PoseFrame, base: PoseFrame): number | null {
  const side = d.laterality === "bilateral" ? "left" : "left";
  const baseline = d.metric.baselineOf ? d.metric.baselineOf(base, side) : null;
  const v = d.metric.compute(f, side, { baseline });
  return v === null || !Number.isFinite(v) ? null : v;
}
const delta = (d: ExerciseDefinition, mv: PoseParams, turn: number) => {
  const base = makeFrame(0, { turn }), moved = makeFrame(0, { ...mv, turn });
  const a = value(d, base, base), b = value(d, moved, base);
  return a === null || b === null ? null : b - a;
};

export interface SensitivityRow { id: string; active: boolean; view: string; move: string | null; nominal: number | null; unit: string; pct: (number | null)[]; worstInsideGate: number | null }
export function sensitivity(d: ExerciseDefinition): SensitivityRow {
  const nominalTurn = d.view === "side" ? 90 : 0;
  const mv = MOVES[d.id];
  const dv0 = mv ? delta(d, mv[1], nominalTurn) : null;
  const best: [string, PoseParams, number] | null = mv && dv0 !== null && Math.abs(dv0) > 1e-6 ? [mv[0], mv[1], dv0] : null;
  if (!best) return { id: d.id, active: !INACTIVE.has(d.id), view: d.view, move: null, nominal: null, unit: d.metric.unit, pct: TURNS.map(() => null), worstInsideGate: null };
  const pct = TURNS.map((t) => { const dv = delta(d, best![1], t); return dv === null ? null : Math.round((100 * dv) / best![2]); });
  // Sample every 5 deg inside the gate, including its edge, for the worst case.
  const gate = Array.from({ length: 19 }, (_, i) => i * 5).filter((t) => (d.view === "side" ? t >= SIDE_MIN_TURN : t <= FRONT_MAX_TURN));
  const inside = gate.map((t) => { const dv = delta(d, best![1], t); return dv === null ? null : Math.round((100 * dv) / best![2]); });
  const worst = inside.some((x) => x === null) ? null : (inside as number[]).reduce((w, x) => (Math.abs(100 - x) > Math.abs(100 - w) ? x : w), 100);
  return { id: d.id, active: !INACTIVE.has(d.id), view: d.view, move: best[0], nominal: Math.round(best[2] * 10) / 10, unit: d.metric.unit, pct, worstInsideGate: worst };
}

export function sensitivityMarkdown(): string {
  const rows = EXERCISES.map(sensitivity);
  const covered = rows.filter((r) => r.move);
  const bad = covered.filter((r) => r.worstInsideGate !== null && Math.abs(100 - r.worstInsideGate) > 20);
  return [
    "# View sensitivity of exercise measurements (synthetic)",
    "",
    "Generated by `node bench/camera/view-sensitivity.ts > docs/CAMERA_VIEW_SENSITIVITY.md`. **Evidence tier: SYNTHETIC.**",
    "An ideal skeleton (every landmark visible, orthographic camera, no model error) is turned away from the exercise's",
    "intended view. Each cell is how much of the movement the metric still reports at that body turn (100 % = as at the",
    "intended view; 0 deg = facing the camera, 90 deg = side-on). Real cameras add perspective, self-occlusion and model",
    "error, so real robustness is lower than shown. Exercises whose movement the generator cannot make are listed without",
    "numbers (its arms move only sideways, the thigh cannot lift, and there are no lying or kneeling poses).",
    "A 3D joint angle (from the model's world coordinates) does not change with turn on an ideal skeleton; on a real camera",
    "the model's depth estimate is its weakest axis (front-view knee angles were 5-25 deg off in earlier checks). A",
    "measurement taken in the picture plane shrinks as the movement turns out of that plane (roughly with the cosine).",
    "",
    `The tracker's view gate lets front-view exercises count up to ${FRONT_MAX_TURN} deg of turn and side-view exercises from ${SIDE_MIN_TURN} deg.`,
    `"Worst inside gate" is the reading furthest from 100 % that the gate still allows. Covered: ${covered.length} of ${rows.length} exercises;`,
    `off by more than 20 % somewhere inside the gate: ${bad.length} (${bad.map((r) => r.id).join(", ") || "none"}).`,
    "",
    `| exercise | status | intended view | movement used | change at intended view | ${TURNS.map((t) => `${t} deg`).join(" | ")} | worst inside gate |`,
    `|---|---|---|---|---|${TURNS.map(() => "---").join("|")}|---|`,
    ...rows.map((r) => `| ${r.id} | ${r.active ? "active" : "inactive"} | ${r.view} | ${r.move ?? "not covered by the generator"} | ${r.nominal === null ? "–" : `${r.nominal} ${r.unit}`} | ${r.pct.map((x) => (x === null ? "–" : `${x} %`)).join(" | ")} | ${r.worstInsideGate === null ? "–" : `${r.worstInsideGate} %`} |`),
    "",
  ].join("\n");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.stdout.write(sensitivityMarkdown());
