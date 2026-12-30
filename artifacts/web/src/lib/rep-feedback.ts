/**
 * One accepted repetition drives everything the person sees and hears (owner, 11 Dec 2026, after the phone test: "a
 * successful repetition sound must never occur without a corresponding accepted repetition").
 *
 * An engine "rep" event is a movement the engine found complete. It is an ACCEPTED rep only if it moves the count within
 * the set: not before the start signal, not on an alternating side that already has its share, not after the set's target.
 * The success sound, the counter, the spoken number (the coaches speak a number only when this count rises) and the saved
 * result all follow the accepted count. Partial, uncertain and rejected movements never give success feedback.
 */
type Side = "left" | "right";
type DefLike = { kind: string; laterality: string };
type SnapLike = { holdsCompleted: number; reps: { full: number; fullLeft: number; fullRight: number } };

/** Counts at the start of a set (for the count within the set). */
export type CountMark = { total: number; left: number; right: number };
export const NO_MARK: CountMark = { total: 0, left: 0, right: 0 };
export function markOf(s: SnapLike): CountMark {
  return { total: s.holdsCompleted + s.reps.full, left: s.reps.fullLeft, right: s.reps.fullRight };
}

/**
 * 27 Dec 2026 audit: whether a partial attempt reached the range but was not held. Compared by text, not by object:
 * the tracker's cue comes from @kynex/motion-experimental, and the original @kynex/motion HOLD_CUE is a different
 * object with the same words, so `cue === HOLD_CUE` was never true and every partial was shown as short of range.
 */
export const HOLD_CUE_EN = "Hold the end position a little longer.";
export const isHoldPartial = (cue: { en: string } | null | undefined) => cue?.en === HOLD_CUE_EN;

/** The on-screen tip after a partial attempt (the voice says the coach's line). */
export function partialTip(hold: boolean, lang: "en" | "hi"): string {
  if (hold) return lang === "en" ? "Full range reached: hold the top a little longer." : "पूरी सीमा तक पहुँचे: ऊपर थोड़ा और रुकिए।";
  return lang === "en" ? "Not counted. Move only as far as is comfortable." : "गिना नहीं गया। जितना आराम से हो सके, उतना ही कीजिए।";
}

/** 29 Dec 2026 whole-rep identity check: the on-screen line after a movement discarded because tracking was interrupted.
 * Says it is not the patient's fault and to repeat it. Text only: no Fola clip yet, so silent (D-074). */
export function discardedTip(lang: "en" | "hi"): string {
  return lang === "en" ? "Tracking was interrupted, so that one wasn't counted. Please do it again." : "कैमरा बीच में आपको खो बैठा, इसलिए वह गिना नहीं गया। कृपया उसे फिर से कीजिए।";
}

const alternating = (def: DefLike) => def.kind === "reps" && def.laterality === "alternating";

/**
 * The count within the current set. FIX-07 / FIX-15: every accepted rep of an alternating exercise moves the counter
 * once, toward 2 x reps per set, each side capped at its share (extra reps on one side are not credited).
 */
export function setCountOf(def: DefLike, s: SnapLike, m: CountMark, perSet: number): number {
  if (alternating(def)) return Math.min(perSet, s.reps.fullLeft - m.left) + Math.min(perSet, s.reps.fullRight - m.right);
  return s.holdsCompleted + s.reps.full - m.total;
}
/** Reps (or holds) the set needs: alternating exercises need `perSet` on each side. */
export const setTargetOf = (def: DefLike, perSet: number) => (alternating(def) ? perSet * 2 : perSet);

export interface RepFeedback {
  /** Accepted reps (or holds) this frame. */
  accepted: number;
  /** The success sound may play (something was accepted this frame). */
  success: boolean;
  /** Alternating: a complete rep landed on a side that already has its share; tell the person to switch to this side. */
  switchTo: Side | null;
}

/**
 * Feedback for one frame. `before` / `after`: the count within the set before and after this frame's engine update
 * (both 0 before the start signal). `fullSides`: the side of each complete rep the engine reported this frame.
 */
export function repFeedback(def: DefLike, before: number, after: number, s: SnapLike, m: CountMark, perSet: number, fullSides: (Side | null)[]): RepFeedback {
  const accepted = Math.max(0, after - before);
  let switchTo: Side | null = null;
  if (alternating(def) && fullSides.length > accepted) {
    const done = { left: s.reps.fullLeft - m.left >= perSet, right: s.reps.fullRight - m.right >= perSet };
    for (const side of fullSides) {
      if (!side) continue;
      const other: Side = side === "left" ? "right" : "left";
      if (done[side] && !done[other]) switchTo = other;
    }
  }
  return { accepted, success: accepted > 0, switchTo };
}

/** What a success sound is for: a complete rep, a completed hold. */
export const isSuccessSound = (sound: string | null) => sound === "rep" || sound === "done";

/**
 * The saved reps of one set: alternating exercises keep the first `perSet` complete reps per side (in the order they
 * ended); later complete reps on a side that already had its share were not accepted and are left out. Partial reps are
 * kept (they are saved as partial, never as counted).
 */
export function acceptedRepsOf<T extends { full: boolean; side: Side | null; endMs: number }>(def: DefLike, reps: readonly T[], perSet: number): { kept: T[]; dropped: T[] } {
  if (!alternating(def)) return { kept: [...reps], dropped: [] };
  const seen = { left: 0, right: 0 };
  const kept: T[] = [];
  const dropped: T[] = [];
  for (const r of [...reps].sort((a, b) => a.endMs - b.endMs)) {
    if (r.full && r.side && seen[r.side]++ >= perSet) dropped.push(r);
    else kept.push(r);
  }
  return { kept: reps.filter((r) => kept.includes(r)), dropped };
}

export const SWITCH_TEXT = {
  left: { en: "That side is done. Now your left side.", hi: "यह हिस्सा पूरा हुआ। अब बायाँ हिस्सा।" },
  right: { en: "That side is done. Now your right side.", hi: "यह हिस्सा पूरा हुआ। अब दायाँ हिस्सा।" },
} as const;
