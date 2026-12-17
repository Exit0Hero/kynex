import type { Side } from "@kynex/motion";

/**
 * A left-and-right exercise (neck rotation, side bend, marching): one rep is a turn each way, so a turn to one side is
 * half a rep (the project head, 17 Dec 2026: "A neck exercise turned one way is not 1 rep. That's half a rep").
 * The tracker counts each side's good turns; the rep count is the smaller of the two. Whatever one side has beyond
 * that is the half that is done and waiting for the other.
 */
export interface Halves {
  /** The left half of the next rep is done. */
  left: boolean;
  /** The right half of the next rep is done. */
  right: boolean;
  /** The side still to do to finish this rep; null when neither half is done yet. */
  next: Side | null;
}

export function halvesOf(fullLeft: number, fullRight: number): Halves {
  const reps = Math.min(fullLeft, fullRight);
  const left = fullLeft > reps;
  const right = fullRight > reps;
  return { left, right, next: left ? "right" : right ? "left" : null };
}

/** What an exercise's reps came to: the reps done and how many of those had a form note. */
export interface RepTally {
  done: number;
  flawed: number;
}

interface LoggedRep {
  side: string | null;
  full: boolean;
  faults: readonly unknown[];
}

/**
 * Every counted rep counts, whatever its form; a rep with a form note is added to `flawed` (17 Dec 2026).
 * A left-and-right exercise counts a rep as a turn each way: the n-th good left and the n-th good right make rep n,
 * and the rep needs a correction if either half did.
 */
export function repTally(reps: readonly LoggedRep[], alternating: boolean): RepTally {
  const counted = reps.filter((r) => r.full);
  if (!alternating) return { done: counted.length, flawed: counted.filter((r) => r.faults.length > 0).length };
  const left = counted.filter((r) => r.side === "left").map((r) => r.faults.length > 0);
  const right = counted.filter((r) => r.side === "right").map((r) => r.faults.length > 0);
  const done = Math.min(left.length, right.length);
  let flawed = 0;
  for (let i = 0; i < done; i++) if (left[i] || right[i]) flawed++;
  return { done, flawed };
}
