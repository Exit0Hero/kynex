import type { Side } from "@kynex/motion";

/**
 * What the exercise screen says about sides and the first rep (the user's answers on the 27 Dec phone test, approved 28 Dec 2026):
 * say which leg or arm, and again when it changes; say which way to turn first; the first rep learns the person's range.
 * The words match the Fola list (fola-guidance-lines-28-Dec); until a clip exists the screen shows the words without sound.
 */
export type Line = { en: string; hi: string };
const L = (en: string, hi: string): Line => ({ en, hi });

/** One-side-at-a-time exercises: what the side means. "stand": the tracked side is the lifted foot, so they stand on the other. */
type Limb = "leg" | "arm" | "stand";
const LIMB: Record<string, Limb> = {
  "single-leg-stance": "stand",
  "shoulder-flexion": "arm",
  "straight-leg-raise": "leg",
  "hip-extension": "leg",
  "seated-knee-extension": "leg",
  "hamstring-curl": "leg",
  "glutes-all-fours-foam-pads": "leg",
  "hamstring-stretch-belt": "leg",
};

const other = (s: Side): Side => (s === "left" ? "right" : "left");
const EN: Record<Side, string> = { left: "left", right: "right" };
const HI: Record<Side, string> = { left: "लेफ़्ट", right: "राइट" };

/** Said when the exercise starts on a side ("Use your left leg."); null when the exercise has no named limb. */
export function sideStart(id: string, side: Side): Line | null {
  switch (LIMB[id]) {
    case "leg":
      return L(`Use your ${EN[side]} leg.`, `${HI[side]} पैर से कीजिए।`);
    case "arm":
      return L(`Use your ${EN[side]} arm.`, `${HI[side]} हाथ से कीजिए।`);
    case "stand":
      return L(`Stand on your ${EN[other(side)]} leg.`, `${HI[other(side)]} पैर पर खड़े होइए।`);
    default:
      return null;
  }
}

/** Said when the side changes ("Now your right leg."); null when the exercise has no named limb. */
export function sideNext(id: string, side: Side): Line | null {
  switch (LIMB[id]) {
    case "leg":
      return L(`Now your ${EN[side]} leg.`, `अब ${HI[side]} पैर से।`);
    case "arm":
      return L(`Now your ${EN[side]} arm.`, `अब ${HI[side]} हाथ से।`);
    case "stand":
      return L(`Now stand on your ${EN[other(side)]} leg.`, `अब ${HI[other(side)]} पैर पर खड़े होइए।`);
    default:
      return null;
  }
}

/** The side as written under the count: "Left leg", "Left arm", "On your right leg", otherwise "Left side". */
export function sideLabel(id: string, side: Side): Line {
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  switch (LIMB[id]) {
    case "leg":
      return L(`${cap(EN[side])} leg`, `${HI[side]} पैर`);
    case "arm":
      return L(`${cap(EN[side])} arm`, `${HI[side]} हाथ`);
    case "stand":
      return L(`On your ${EN[other(side)]} leg`, `${HI[other(side)]} पैर पर`);
    default:
      return L(`${cap(EN[side])} side`, `${HI[side]} साइड`);
  }
}

/** Left-and-right exercises: which way first, said once when the person is in place and shown on screen. */
export function bothWays(id: string): Line {
  if (id === "neck-rotation" || id === "trunk-rotation") return L("Turn to your left first, then to your right.", "पहले लेफ़्ट की तरफ़ घूमिए, फिर राइट की तरफ़।");
  if (id === "neck-side-bend") return L("Tilt to your left first, then to your right.", "पहले लेफ़्ट की तरफ़ झुकिए, फिर राइट की तरफ़।");
  if (id === "side-bend") return L("Bend to your left first, then to your right.", "पहले लेफ़्ट की तरफ़ झुकिए, फिर राइट की तरफ़।");
  return L("Left side first, then right.", "पहले लेफ़्ट साइड, फिर राइट।");
}

/** The first rep learns the person's range and is not counted (the user, 28 Dec 2026). Never the word "baseline". */
export const FIRST_REP = L(
  "The first one is just for me to learn your range. Go only as far as is comfortable.",
  "पहला वाला सिर्फ़ आपकी रेंज समझने के लिए है। जितना आराम से हो सके, उतना ही कीजिए।",
);
export const COUNTING_STARTS = L("Thank you. Now we start counting.", "शुक्रिया। अब गिनती शुरू करते हैं।");

/**
 * "Squat. 10 reps." (and "2 sets." when the physio set more than one); holds use the existing "Hold for N seconds".
 * Hinglish says "बार" ("10 बार"), never the other word for a repetition, which is also the word for rape (Fola session, 28 Dec 2026).
 */
export function nameAndDose(name: Line, o: { reps: boolean; perSet: number; sets: number; holdSeconds: number }): Line {
  const sets = o.sets > 1 ? L(` ${o.sets} sets.`, ` ${o.sets} सेट।`) : L("", "");
  const dose = o.reps ? L(` ${o.perSet} reps.`, ` ${o.perSet} बार।`) : L(` Hold for ${o.holdSeconds} seconds.`, ` ${o.holdSeconds} सेकंड रोकिए।`);
  return L(`${name.en}.${sets.en}${dose.en}`, `${name.hi}।${sets.hi}${dose.hi}`);
}
