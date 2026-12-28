import { getGetMeQueryKey, useGetMe } from "@kynex/api-client-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import * as original from "@kynex/motion";
import * as experimental from "@kynex/motion-experimental";

/**
 * One counter everywhere (the project head, 28 Dec 2026): every exercise run, in a session and on the try-out page, uses
 * the experimental motion engine (@kynex/motion-experimental), with the first-rep range rule on. The original engine
 * (@kynex/motion) is kept only as a fallback that a test account can pick in Account, on this device, until the new one
 * has passed a phone test. A session keeps the engine it started with.
 */
export type EngineChoice = "original" | "experimental";

// A new key on 28 Dec 2026: a choice saved before "one counter everywhere" is not carried over.
const KEY = "kynex-motion-engine-2";
const listeners = new Set<() => void>();

export function savedEngine(): EngineChoice {
  try {
    return localStorage.getItem(KEY) === "original" ? "original" : "experimental";
  } catch {
    return "experimental";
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
  framingFor: typeof original.framingFor;
  /** Fix 2.2: specific repositioning guidance for a framing issue (experimental only; null = the original's generic lines). */
  framingText: typeof experimental.framingText | null;
  getExercise: typeof original.getExercise;
}

/**
 * The experimental tracker with the first-rep range rule on (the first rep of each side sets the person's range and is
 * not counted; no rep starts before the resting position has been seen still). Options a screen passes still apply.
 */
class RangeTracker extends experimental.ExerciseTracker {
  constructor(def: ConstructorParameters<typeof experimental.ExerciseTracker>[0], options: ConstructorParameters<typeof experimental.ExerciseTracker>[1] = {}) {
    super(def, { firstRepRange: true, ...options });
  }
}

/** Everyone gets the experimental engine; only a test account can fall back to the original one (Account, this device). */
export function motionEngine(testAccount: boolean | undefined): MotionEngine {
  const choice: EngineChoice = testAccount ? savedEngine() : "experimental";
  const m = (choice === "experimental" ? { ...experimental, ExerciseTracker: RangeTracker } : original) as unknown as typeof original;
  const version = choice === "experimental" ? __KYNEX_ENGINE_VERSION_EXPERIMENTAL__ : __KYNEX_ENGINE_VERSION_ORIGINAL__;
  return { choice, version, ExerciseTracker: m.ExerciseTracker, PoseSmoother: m.PoseSmoother, DisplaySmoother: choice === "experimental" ? experimental.DisplaySmoother : null, perCameraFrame: choice === "experimental", workerInference: choice === "experimental", framingFor: m.framingFor, framingText: choice === "experimental" ? experimental.framingText : null, getExercise: m.getExercise };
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
