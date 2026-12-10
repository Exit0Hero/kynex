/**
 * Phase 3 IN1 / Phase 4 E2E1: the per-rep analysis in the saved session format (openapi.yaml RepAnalysis, v1). Sizes are
 * bounded as the API requires; numbers are rounded for storage. Shared by the app and the data-flow tests, so what is
 * tested is what is saved. Engineering values: never clinical findings.
 */
import type { Assessed, RepAnalysis } from "./movement.ts";
import type { MeasurementReliability } from "./reliability.ts";

export interface SavedRepAnalysisV1 {
  v: 1;
  movementDepth: "full" | "partial";
  depth: number;
  counted: boolean;
  formUnassessed: string[];
  phases: { outMs: number; peakMs: number; returnMs: number } | null;
  trajectory: number[];
  rom: { rest: number | null; excursion: number | null; ofSessionBest: number | null };
  confidence: { seen: number; fps: number; maxGapMs: number; level: "ok" | "low" };
  sides?: { left: number | null; right: number | null };
  sideCheck?: { moved: "left" | "right" | null; mismatch: boolean; ambiguous?: boolean; sameAsPrevious?: boolean };
  durationMs?: number | null;
  speed?: { out: number | null; return: number | null };
  muscle?: { concentricMs: number; eccentricMs: number } | null;
  hold?: { peakMs: number | null; heldMs: number };
  assessed?: { range: Assessed; speed: Assessed; timing: Assessed; symmetry?: Assessed };
  turnDeg?: number | null;
  reliability?: MeasurementReliability;
  cycle?: { start: number | null; excursion: number | null; assessed: Assessed };
  session?: { reference: number | null; excursion: number | null; assessed: Assessed };
  symmetry?: { left: number; right: number; diff: number; rel: number; within: boolean } | null;
  formChecks?: Record<string, "fault" | "ok" | "not-assessed">;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const r1n = (x: number | null) => (x === null ? null : r1(x));

export function toSavedAnalysis(a: RepAnalysis): SavedRepAnalysisV1 {
  const checks = Object.entries(a.form.checks).slice(0, 20);
  return {
    v: 1,
    movementDepth: a.movement.depth,
    depth: Math.round(a.depth * 1000) / 1000,
    counted: a.counted,
    formUnassessed: a.form.unassessed.slice(0, 10),
    phases: a.phases ? { outMs: Math.round(a.phases.outMs), peakMs: Math.round(a.phases.peakMs), returnMs: Math.round(a.phases.returnMs) } : null,
    trajectory: a.trajectory.slice(0, 50).map(r1),
    rom: { rest: r1n(a.rom.rest), excursion: r1n(a.rom.excursion), ofSessionBest: a.rom.ofSessionBest },
    confidence: { seen: a.confidence.seen, fps: a.confidence.fps, maxGapMs: a.confidence.maxGapMs, level: a.confidence.level },
    ...(a.sides ? { sides: { left: r1n(a.sides.left), right: r1n(a.sides.right) } } : {}),
    ...(a.sideCheck
      ? {
          sideCheck: {
            moved: a.sideCheck.moved,
            mismatch: a.sideCheck.mismatch,
            ambiguous: a.sideCheck.ambiguous,
            ...(a.sideCheck.sameAsPrevious !== undefined ? { sameAsPrevious: a.sideCheck.sameAsPrevious } : {}),
          },
        }
      : {}),
    durationMs: a.durationMs,
    speed: { out: r1n(a.speed.out), return: r1n(a.speed.return) },
    muscle: a.muscle,
    hold: a.hold,
    assessed: a.assessed,
    turnDeg: a.view.turnDeg,
    reliability: a.reliability,
    cycle: a.cycle,
    session: a.session,
    ...(a.symmetry !== undefined ? { symmetry: a.symmetry } : {}),
    formChecks: Object.fromEntries(checks),
  };
}
