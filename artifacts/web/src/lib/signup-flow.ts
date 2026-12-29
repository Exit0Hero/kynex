/**
 * Two rules every sign-up page follows, after the screen recording of 23 Dec 2026 showed both going wrong.
 *
 * 1. A QUESTION IS NEVER SKIPPED. After an answer is saved the screen moves on only from the question that was
 *    answered, and only once. (The person tapped a choice, then changed it: both saves moved the screen on, and the next
 *    question was passed unanswered.)
 * 2. A SECOND TAP NEVER LANDS ON THE NEXT PAGE. For a moment after the page changes, taps are ignored. (A second tap on
 *    "Continue" landed on "Save and finish later", which sat in the same place on the next page, and left the sign-up.)
 * 3. A SAFETY LINE IS NEVER ANSWERED UNSEEN (24 Dec 2026). On a safety question whose lines do not all fit on the
 *    screen, the button under them reads "See the rest" and only scrolls, until the last line has been on the screen.
 *    Only then does it become "None of these" (or "Next"), so nobody says no to a line they never saw.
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

/** Whether the last safety line is on the screen: its lower edge is inside the part of the page that shows. */
export function lastLineSeen(lastLineBottom: number, viewBottom: number, slack = 2): boolean {
  return lastLineBottom <= viewBottom + slack;
}

/**
 * What the button under a safety question does. "rest": the last line has not been seen yet, so it only scrolls.
 * Once it has: "next" when something is ticked, otherwise "none" ("None of these").
 */
export function safetyButton(lastSeen: boolean, ticked: number): "rest" | "next" | "none" {
  return !lastSeen ? "rest" : ticked > 0 ? "next" : "none";
}
