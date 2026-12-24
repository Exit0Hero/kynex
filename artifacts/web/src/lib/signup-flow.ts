/**
 * Two rules every sign-up page follows, after the screen recording of 23 Dec 2026 showed both going wrong.
 *
 * 1. A QUESTION IS NEVER SKIPPED. After an answer is saved the screen moves on only from the question that was
 *    answered, and only once. (The person tapped a choice, then changed it: both saves moved the screen on, and the next
 *    question was passed unanswered.)
 * 2. A SECOND TAP NEVER LANDS ON THE NEXT PAGE. For a moment after the page changes, taps are ignored. (A second tap on
 *    "Continue" landed on "Save and finish later", which sat in the same place on the next page, and left the sign-up.)
 */

/** Where the screen should be after an answer: the next place only if it is still on the one that was answered. */
export function moveOnFrom<T>(current: T, answeredAt: T, next: T): T {
  return current === answeredAt ? next : current;
}

/** How long taps are ignored after a page change. Long enough for a double tap, too short to notice. */
export const TAP_PAUSE_MS = 450;

/** Whether a tap at `now` counts, for a page that came up at `pageShownAt`. */
export function tapCounts(now: number, pageShownAt: number, pauseMs = TAP_PAUSE_MS): boolean {
  return now - pageShownAt >= pauseMs;
}
