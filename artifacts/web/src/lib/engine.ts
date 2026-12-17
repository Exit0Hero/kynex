import { getGetMeQueryKey, useGetMe } from "@kynex/api-client-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import * as original from "@kynex/motion";
import * as experimental from "@kynex/motion-experimental";
import { type CameraSwitches, resolveSwitches, savedOverrides } from "./camera-switches.ts";

/**
 * The unified camera defaults on for test accounts using the experimental motion engine
 * (@kynex/motion-experimental) instead of the original one (@kynex/motion), chosen in Account.
 * Kept on this device; real patients always get the original. A session keeps the engine it started with.
 * The experimental engine receives changes one at a time, each only after it has been evaluated on its own.
 */
export type EngineChoice = "original" | "experimental";

const KEY = "kynex-motion-engine";
const listeners = new Set<() => void>();

export function savedEngine(): EngineChoice {
  try {
    const choice=localStorage.getItem(KEY);
    return choice === null || choice === "experimental" ? "experimental" : "original";
  } catch {
    return "original";
  }
}

export function setSavedEngine(choice: EngineChoice): void {
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* private mode: just this page */
  }
  listeners.forEach((l) => l());
}

export function useSavedEngine(): [EngineChoice, (c: EngineChoice) => void] {
  const choice = useSyncExternalStore(
    (cb) => (listeners.add(cb), () => listeners.delete(cb)),
    savedEngine,
    () => "original" as EngineChoice,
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
  framingFor: typeof original.framingFor;
  /** Fix 2.2: specific repositioning guidance for a framing issue (experimental only; null = the original's generic lines). */
  framingText: typeof experimental.framingText | null;
  getExercise: typeof original.getExercise;
  /** Per-change camera switches for this session (camera-switches.ts); recorded in diagnostics and benchmarks. */
  switches: CameraSwitches;
}

/** Only test accounts may use the experimental engine; everyone else always gets the original. */
export function motionEngine(testAccount: boolean | undefined): MotionEngine {
  const choice: EngineChoice = testAccount ? savedEngine() : "original";
  const m = (choice === "experimental" ? experimental : original) as unknown as typeof original;
  const version = choice === "experimental" ? __KYNEX_ENGINE_VERSION_EXPERIMENTAL__ : __KYNEX_ENGINE_VERSION_ORIGINAL__;
  const switches = resolveSwitches(choice, choice === "experimental" ? savedOverrides() : {});
  return {
    choice,
    version,
    ExerciseTracker: m.ExerciseTracker,
    PoseSmoother: m.PoseSmoother,
    DisplaySmoother: choice === "experimental" && switches.displaySmoothing ? experimental.DisplaySmoother : null,
    perCameraFrame: switches.cameraFrameScheduling,
    workerInference: switches.workerInference,
    framingFor: m.framingFor,
    framingText: choice === "experimental" ? experimental.framingText : null,
    getExercise: m.getExercise,
    switches,
  };
}

/** The engine for one exercise run: chosen once when it starts, so switching mid-session changes nothing. */
export function useMotionEngine(): MotionEngine | null {
  const me = useGetMe({ query: { queryKey: getGetMeQueryKey(), retry: false, staleTime: 60_000 } });
  const test = me.data?.status === 200 && me.data.data.role === "patient" && me.data.data.testAccount;
  // A cold user query must not permanently lock a test session to Original.
  // Fail closed if the resolved account is not an authorized test patient.
  const [engine, setEngine] = useState<MotionEngine | null>(() => me.isPending ? null : motionEngine(test));
  useEffect(() => {
    if (!me.isPending) setEngine(previous => previous ?? motionEngine(test));
  }, [me.isPending, test]);
  return engine;
}

/** The web app build that is running (commit, branch, build time), recorded with every result. */
export const APP_BUILD: string = __KYNEX_APP_BUILD__;
