import { getDb, schema } from "@kynex/db";
import { and, asc, eq, gt, gte, inArray, isNotNull, lt, ne } from "drizzle-orm";
import { createHash } from "node:crypto";
import { isTestAccount } from "../auth/reset-journey.ts";
import type { SignedInUser } from "../auth/sessions.ts";
import { logActivity } from "../care/activity.ts";
import { addDays, atMinute, clock, dayOf, describeTime, minuteOf, today, weekdayOf } from "../care/time.ts";
import { card, centreById } from "../centres/search.ts";
import type { Centre } from "../centres/list.ts";
import { ACTIVE, RULES } from "./rules.ts";

const { appointments, users, visitTypes } = schema;

/**
 * VISITS AT A QI SPINE CENTRE, booked by the patient on the centre calendar. They are ordinary `appointments`, with a
 * centre in place of a doctor, and share the clock, the notice and the 60 days of the booking rules.
 *
 * Monday to Saturday, every 30 minutes, first 9:00 am, last 7:30 pm, so the day ends at 8 (project head, 26 Dec 2026).
 */
export const CENTRE_DAY = { firstMinute: 9 * 60, lastMinute: 19 * 60 + 30, stepMinutes: 30, closedWeekday: 0 } as const;

/**
 * ONE SWITCH. The centres' own booking system is not connected yet, so about two in five times are shown as taken, made
 * up from the centre, the day and the time: the same for everybody, every time the page opens. Bookings made meanwhile
 * are marked `test` and the screen says so. Before launch: connect the real times, set KYNEX_SAMPLE_CENTRE_TIMES=off,
 * and delete the rows of `appointments` where `test` is true.
 * Fork (project head, 30 Dec 2026): the made-up taken times are shown to test accounts only. Everyone else sees the real
 * rules (closed, past, booked) and nothing invented; their bookings are still marked `test` while this switch is on.
 */
export const sampleTimes = () => process.env.KYNEX_SAMPLE_CENTRE_TIMES !== "off";
/** Whether this person sees the made-up taken times: the switch is on and they are a test account. */
export const seesSampleTimes = (user: { role: string; mobile: string | null } | null | undefined) =>
  sampleTimes() && !!user && user.role === "patient" && isTestAccount(user.mobile);
const madeUpTaken = (samples: boolean, centreId: string, day: string, minute: number) => samples && createHash("sha256").update(`${centreId}|${day}|${minute}`).digest()[0]! % 5 < 2;

export type SlotState = "free" | "taken" | "past" | "closed";
export const isDay = (d: unknown): d is string => typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).toJSON()?.slice(0, 10) === d;

const lastDay = () => addDays(today(), RULES.horizonDays);
const minutes = () => {
  const out: number[] = [];
  for (let m: number = CENTRE_DAY.firstMinute; m <= CENTRE_DAY.lastMinute; m += CENTRE_DAY.stepMinutes) out.push(m);
  return out;
};

/** Why a time cannot be booked, before looking at other people's bookings. */
function ruleState(samples: boolean, centreId: string, day: string, minute: number): SlotState {
  if (weekdayOf(day) === CENTRE_DAY.closedWeekday || day > lastDay()) return "closed";
  if (atMinute(day, minute).getTime() < clock.now().getTime() + RULES.minNoticeMinutes * 60_000) return "past";
  return madeUpTaken(samples, centreId, day, minute) ? "taken" : "free";
}

/** Every time of each day from `from` to `to` (at most six weeks), with whether it can be booked. */
export async function centreDays(centreId: string, from: string, to: string, samples = false) {
  const { db } = await getDb();
  const end = to > addDays(from, 41) ? addDays(from, 41) : to;
  const rows = await db
    .select({ at: appointments.startsAt })
    .from(appointments)
    .where(and(eq(appointments.centreId, centreId), inArray(appointments.status, ACTIVE), gte(appointments.startsAt, atMinute(from, 0)), lt(appointments.startsAt, atMinute(addDays(end, 1), 0))));
  const booked = new Set(rows.map((r) => r.at.getTime()));
  const days = [];
  for (let day = from; day <= end; day = addDays(day, 1)) {
    const slots = minutes().map((minute) => {
      const at = atMinute(day, minute);
      const state = ruleState(samples, centreId, day, minute);
      return { minute, startsAt: at.toISOString(), state: state === "free" && booked.has(at.getTime()) ? ("taken" as const) : state };
    });
    days.push({ day, open: slots.some((s) => s.state === "free"), slots });
  }
  return { days, today: today(), lastDay: lastDay(), test: sampleTimes() };
}

type Visit = typeof appointments.$inferSelect;
const dto = (v: Visit) => {
  const c = centreById(v.centreId)!;
  return { id: v.id, centre: card(c), startsAt: v.startsAt.toISOString(), day: dayOf(v.startsAt), minute: minuteOf(v.startsAt), test: v.test };
};
export type CentreVisit = ReturnType<typeof dto>;

const upcoming = (patientId: string) => and(eq(appointments.patientId, patientId), isNotNull(appointments.centreId), inArray(appointments.status, ACTIVE), gt(appointments.endsAt, clock.now()));

/** The visit a patient has booked at a centre and that is still to come, or null. */
export async function centreVisit(patientId: string): Promise<CentreVisit | null> {
  const { db } = await getDb();
  const [v] = await db.select().from(appointments).where(upcoming(patientId)).orderBy(asc(appointments.startsAt)).limit(1);
  return v && centreById(v.centreId) ? dto(v) : null;
}

export type BookResult = { ok: true; visit: CentreVisit } | { ok: false; why: "taken" | "past" | "closed" | "clash" };

const taken = (e: unknown): boolean => {
  const x = e as { code?: string; cause?: unknown };
  return x?.code === "23505" || (!!x?.cause && taken(x.cause));
};

/**
 * Books a visit, or moves the one they have: a patient holds one at a time, and the old time is let go only when the
 * new one is theirs. If two people press at the same moment, the database gives the time to one and refuses the other.
 */
export async function bookCentre(user: SignedInUser, centre: Centre, start: Date): Promise<BookResult> {
  const day = dayOf(start);
  const minute = minuteOf(start);
  if (!minutes().includes(minute) || atMinute(day, minute).getTime() !== start.getTime()) return { ok: false, why: "closed" };
  const state = ruleState(seesSampleTimes(user), centre.id, day, minute);
  if (state !== "free") return { ok: false, why: state };
  const { db } = await getDb();
  const ends = new Date(start.getTime() + CENTRE_DAY.stepMinutes * 60_000);
  try {
    const { visit, moved } = await db.transaction(async (tx) => {
      // One press at a time for this patient, so two quick presses cannot make two visits.
      await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for("update");
      const [now] = await tx.select().from(appointments).where(upcoming(user.id)).orderBy(asc(appointments.startsAt)).limit(1);
      // A video call or visit with their doctor at that hour.
      const [other] = await tx
        .select({ id: appointments.id })
        .from(appointments)
        .where(and(eq(appointments.patientId, user.id), inArray(appointments.status, ACTIVE), lt(appointments.startsAt, ends), gt(appointments.endsAt, start), now ? ne(appointments.id, now.id) : undefined))
        .limit(1);
      if (other) throw new Clash();
      const at = { centreId: centre.id, startsAt: start, endsAt: ends, test: sampleTimes(), updatedAt: clock.now() };
      if (now) {
        const [v] = await tx.update(appointments).set({ ...at, status: "booked" }).where(eq(appointments.id, now.id)).returning();
        return { visit: v!, moved: true };
      }
      const [type] = await tx.select({ id: visitTypes.id }).from(visitTypes).where(and(eq(visitTypes.clinicId, user.clinicId), eq(visitTypes.code, "assessment"))).limit(1);
      if (!type) throw new Error("The visit type for a first assessment is missing.");
      const [v] = await tx.insert(appointments).values({ clinicId: user.clinicId, patientId: user.id, visitTypeId: type.id, createdBy: user.id, ...at }).returning();
      return { visit: v!, moved: false };
    });
    // Booking a visit is choosing the centre journey.
    await db.update(users).set({ journey: "centre", centreId: centre.id, updatedAt: new Date() }).where(eq(users.id, user.id));
    await logActivity({ user, patientId: user.id, kind: moved ? "booking.moved" : "booking.created", summary: `Visit at the ${centre.name} centre ${moved ? "moved to" : "booked for"} ${describeTime(start)}${visit.test ? " (test booking)" : ""}.`, detail: { appointmentId: visit.id, centreId: centre.id } });
    return { ok: true, visit: dto(visit) };
  } catch (e) {
    if (e instanceof Clash) return { ok: false, why: "clash" };
    if (taken(e)) return { ok: false, why: "taken" };
    throw e;
  }
}
class Clash extends Error {}

/** Cancels the visit still to come. The time is free for others at once. False when there is none. */
export async function cancelCentre(user: SignedInUser): Promise<boolean> {
  const { db } = await getDb();
  const [v] = await db.update(appointments).set({ status: "cancelled", cancelledBy: user.id, updatedAt: clock.now() }).where(upcoming(user.id)).returning();
  if (!v) return false;
  await logActivity({ user, patientId: user.id, kind: "booking.cancelled", summary: `Visit at the ${centreById(v.centreId)?.name ?? ""} centre on ${describeTime(v.startsAt)} cancelled.`, detail: { appointmentId: v.id } });
  return true;
}
