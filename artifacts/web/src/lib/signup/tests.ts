/**
 * The short movement tests offered at the end of sign-up (approved 23 Dec 2026, version 2 drawings).
 *
 * NOT CONFIRMED BY A PHYSIO. Only the one test in the approved drawing is here, as a sample for the team to try:
 * which movements are safe to ask for at home, how many times, and what to do with the answers are the physio's to
 * decide. Until then the screen says "Sample test". Add or change tests ONLY from the physio's confirmed list.
 */
export interface MovementTest {
  id: string;
  /** The camera exercise that counts it (lib/motion). */
  exercise: string;
  reps: number;
  name: { en: string; hi: string };
  /** For "You stopped during: …". */
  during: { en: string; hi: string };
  cue: { en: string; hi: string };
}

export const MOVEMENT_TESTS: MovementTest[] = [
  {
    id: "lean-back",
    exercise: "back-extension",
    reps: 5,
    name: { en: "Lean back, gently", hi: "धीरे से पीछे झुकिए" },
    during: { en: "leaning back", hi: "पीछे झुकना" },
    cue: { en: "Hands on your hips. Only as far as is comfortable.", hi: "हाथ hips पर। जितना आराम से हो, उतना ही।" },
  },
];

export type TestsState = "none" | "done" | "stopped";
const KEY = "kynex-movement-tests";

/** Whether this phone has done the tests since the questions were last finished. */
export function testsState(): TestsState {
  try {
    const v = localStorage.getItem(KEY);
    return v === "done" || v === "stopped" ? v : "none";
  } catch {
    return "none";
  }
}
export function setTestsState(s: TestsState): void {
  try {
    if (s === "none") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, s);
  } catch {
    /* private mode: asked again next time */
  }
}
