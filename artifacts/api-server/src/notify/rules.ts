import { addDays, atMinute, dayOf, minuteOf } from "../care/time.ts";
import type { Template } from "./templates.ts";

/** Proposed limits (for the project head to confirm). */
export const LIMITS = {
  /** All kinds together. Physio messages and visit reminders still get through after this. */
  perDay: 3,
  offersPerWeek: 1,
  /** "The app has been updated", however many versions are published that day. */
  updatesPerDay: 1,
  /** "There is still time today" at most this often. */
  missedPerWeek: 2,
  /** Offers only between these times, whatever the quiet hours say (minutes after midnight, India). */
  offersFrom: 10 * 60,
  offersUntil: 19 * 60,
  /** No offers for this many days after a red flag, extreme pain or a safety stop. */
  offersAfterSafetyDays: 7,
} as const;

export interface Choices {
  care: boolean;
  updates: boolean;
  offers: boolean;
  reminderMinute: number | null;
  quietStart: number;
  quietEnd: number;
}
/** Until the patient chooses: care and app updates on (nothing reaches a phone before they allow it), offers off, quiet 9 pm to 8 am. */
export const STARTING_CHOICES: Choices = { care: true, updates: true, offers: false, reminderMinute: null, quietStart: 21 * 60, quietEnd: 8 * 60 };

/** Is this minute of the day inside the quiet hours? They usually run over midnight. Same start and end: none. */
export const isQuiet = (minute: number, start: number, end: number) =>
  start === end ? false : start < end ? minute >= start && minute < end : minute >= start || minute < end;

/** The next moment the clock shows `minute`, India time. */
export function nextAt(now: Date, minute: number): Date {
  const today = atMinute(dayOf(now), minute);
  return today > now ? today : atMinute(addDays(dayOf(now), 1), minute);
}

export interface Situation {
  now: Date;
  kind: string;
  template: Template;
  expiresAt: Date;
  choices: Choices;
  /** Null when the age is not known. */
  age: number | null;
  /** A red flag, extreme pain or safety stop in the last days. */
  recentSafety: boolean;
  /** An exercise session is going on right now. */
  inSession: boolean;
  /** It no longer applies: the session is done, or the visit was cancelled or moved. */
  stale: boolean;
  /** It may still apply, but not from this server: look again in a quarter of an hour. */
  later: boolean;
  sentToday: number;
  offersThisWeek: number;
  updatesToday: number;
  hasDevice: boolean;
}

export type Decision =
  | { act: "send" }
  | { act: "wait"; until: Date }
  /** `list`: it may still appear in the app's own list, only the phone stays silent. */
  | { act: "skip"; reason: string; list: boolean };

/** What to do with one waiting message, right now. Checked at the moment of sending, never earlier. */
export function decide(s: Situation): Decision {
  const { template: t, choices: c } = s;
  const skip = (reason: string, list = false): Decision => ({ act: "skip", reason, list: list && t.listed });
  if (s.stale) return skip("no_longer_applies");
  if (s.now >= s.expiresAt) return skip("too_late", t.group === "care");

  if (t.group === "offers") {
    if (s.age === null || s.age < 18) return skip("not_adult");
    // Never next to a safety message, not even inside the app.
    if (s.recentSafety) return skip("recent_safety");
    if (!c.offers) return skip("offers_off");
    if (s.offersThisWeek >= LIMITS.offersPerWeek) return skip("limit");
  } else if (t.group === "updates") {
    if (!c.updates) return skip("updates_off");
    if (s.updatesToday >= LIMITS.updatesPerDay) return skip("limit");
  } else if (!c.care && s.kind !== "test") return skip("care_off", true);

  // Nothing interrupts a session: look again in a quarter of an hour.
  if (s.inSession || s.later) return { act: "wait", until: new Date(s.now.getTime() + 15 * 60_000) };

  const minute = minuteOf(s.now);
  // The exercise reminder comes at the time the patient picked, even inside their quiet hours. A test is asked for on the spot.
  const ownTime = s.kind === "exercise_reminder" || s.kind === "test";
  if (!ownTime && isQuiet(minute, c.quietStart, c.quietEnd)) return { act: "wait", until: nextAt(s.now, c.quietEnd) };
  if (t.group === "offers" && isQuiet(minute, LIMITS.offersUntil, LIMITS.offersFrom)) return { act: "wait", until: nextAt(s.now, LIMITS.offersFrom) };

  if (!t.important && s.sentToday >= LIMITS.perDay) return skip("limit", t.group === "care");
  if (!s.hasDevice) return skip("no_device", true);
  return { act: "send" };
}
