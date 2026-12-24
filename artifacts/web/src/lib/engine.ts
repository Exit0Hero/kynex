import { getGetMeQueryKey, useGetMe } from "@kynex/api-client-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import * as original from "@kynex/motion";
import * as experimental from "@kynex/motion-experimental";
import { type CameraSwitches, resolveSwitches, testAccountOverrides } from "./camera-switches.ts";

/**
 * ONE camera engine (owner decision 19 Dec 2026, docs/camera-evidence/2026-12-19_unified-engine-criteria.md): every
 * account counts with @kynex/motion-experimental. There is no Original/Experimental choice any more. @kynex/motion stays in
 * the repository unchanged as a frozen offline baseline (replays and benchmarks only).
 * Research controls stay test-account only: camera-switch overrides apply to test accounts; real patients always get the
 * reviewed defaults. "original" remains a type value only so results saved by older app builds can still be read.
 */
export type EngineChoice = "original" | "experimental";

const KEY = "kynex-motion-engine";
const listeners = new Set<() => void>();

/** Unified engine: always "experimental". A choice saved by an older build is ignored (and cleared by setSavedEngine). */
export function savedEngine(): EngineChoice {
  return "experimental";
}

export function setSavedEngine(_choice: EngineChoice): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* private mode: just this page */
  }
  listeners.forEach((l) => l());
}

export function useSavedEngine(): [EngineChoice, (c: EngineChoice) => void] {
  const choice = useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    savedEngine,
    () => "experimental" as EngineChoice,
  );
  return [choice, setSavedEngine];
}

/** The parts of the engine that do live tracking. Both packages export the same API. */
export interface MotionEngine {
  choice: EngineChoice;
  /** Package version plus the commit that last changed this engine (set at build time). */
  version: string;
  ExerciseTracker: typeof original.ExerciseTracker;
  PoseSmoother: typeof original.PoseSmoother;
  /** Drawing only (fix 2.1); null = draw the PoseSmoother output, as the original engine always does. */
  DisplaySmoother: typeof experimental.DisplaySmoother | null;
  /** Fix 2.4: one model run per new camera frame (experimental only). */
  perCameraFrame: boolean;
  /** Fix 2.5: model in a Web Worker where supported (experimental only). */
  workerInference: boolean;
  /**
   * Which body parts must be in the picture. Test accounts (owner decision 23 Dec 2026): neck rotation and side bend use
   * head-and-shoulders framing (bench/results/2026-12-23-neck-false-reps); everyone else gets the reviewed framing.
   */
  framingFor: (def: Parameters<typeof experimental.framingFor>[0]) => experimental.Framing;
  /** Fix 2.2: specific repositioning guidance for a framing issue (experimental only; null = the original's generic lines). */
  framingText: typeof experimental.framingText | null;
  getExercise: typeof original.getExercise;
  /** Per-change camera switches for this session (camera-switches.ts); recorded in diagnostics and benchmarks. */
  switches: CameraSwitches;
}

/** Exercises the owner approved for head-and-shoulders framing on test accounts (23 Dec 2026). */
const HEAD_FRAMED = new Set(["neck-rotation", "neck-side-bend"]);

/** U1: every account gets the one engine. Camera-switch overrides (research) apply to test accounts only. */
export function motionEngine(testAccount: boolean | undefined): MotionEngine {
  const choice: EngineChoice = "experimental";
  const m = experimental as unknown as typeof original;
  const version = __KYNEX_ENGINE_VERSION_EXPERIMENTAL__;
  const switches = resolveSwitches(choice, testAccount ? testAccountOverrides() : {});
  return {
    choice,
    version,
    ExerciseTracker: m.ExerciseTracker,
    PoseSmoother: m.PoseSmoother,
    DisplaySmoother: switches.displaySmoothing ? experimental.DisplaySmoother : null,
    perCameraFrame: switches.cameraFrameScheduling,
    // Worker remains an unaccepted device research option, not a patient default.
    workerInference: testAccount === true && switches.workerInference,
    framingFor: testAccount ? (def) => (HEAD_FRAMED.has(def.id) && experimental.headFramingEligible(def) ? "head" : experimental.framingFor(def)) : experimental.framingFor,
    framingText: experimental.framingText,
    getExercise: m.getExercise,
    switches,
  };
}

/** The engine for one exercise run: chosen once when it starts, so switching mid-session changes nothing. */
export function useMotionEngine(): MotionEngine | null {
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey(), retry: false, staleTime: 60_000 } });
  const test = me.data?.status === 200 && me.data.data.role === "patient" && me.data.data.testAccount;
  // The engine is the same for everyone; the account only decides whether research overrides apply.
  const [engine, setEngine] = useState<MotionEngine | null>(() => me.isPending ? null : motionEngine(test));
  useEffect(() => {
    if (!me.isPending) setEngine(previous => previous ?? motionEngine(test));
  }, [me.isPending, test]);
  return engine;
}

/** The web app build that is running (commit, branch, build time), recorded with every result. */
export const APP_BUILD: string = __KYNEX_APP_BUILD__;
