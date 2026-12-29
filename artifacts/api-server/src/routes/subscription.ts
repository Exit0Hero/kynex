import { getDb, schema } from "@kynex/db";
import { and, desc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { Router, type Request, type Response } from "express";
import { requireRole, type SignedInUser } from "../auth/sessions.ts";
import { clock } from "../care/time.ts";
import { journeyOf } from "../centres/journey.ts";
import { everythingOpen } from "../shop/access.ts";
import { plansFor, seesSamples } from "../shop/catalogue.ts";
import { keep } from "./questionnaire.ts";
import { mustFit, NOT_OPEN, providerFor, TEST_NOTICE, type PayProvider, type PayResult } from "../shop/pay.ts";

const { payments, safetyFlags, signupSaid, subscriptionPlans, subscriptions, users } = schema;

/**
 * The subscription for patients with no centre near them (director's direction, 26 Dec 2026).
 *
 * It is offered only AFTER the 12 questions, and never while a safety answer is waiting for the clinic: nobody is
 * asked to pay before Kynex knows it is safe for them to start. It is offered once, after "Here is your first picture",
 * and only to someone with no centre near (centres/journey.ts: what they chose on "Where do you live?").
 * Nothing in the app is locked by it: see shop/access.ts.
 */
export const subscriptionRouter = Router();
const patient = requireRole("patient");
/** Kept with the other small sign-up marks, so starting again clears it. */
const OFFERED = "plan.offered";

/** The same day `n` months later, or that month's last day (31 January + 1 month = 28 February). */
export function addMonths(from: Date, n: number): Date {
  const d = new Date(from);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(from.getUTCDate(), last));
  return d;
}

/** Why this person cannot be offered a plan now, or null when they can. */
async function whyNot(user: SignedInUser): Promise<"questions" | "safety" | "centre" | null> {
  const { db } = await getDb();
  const [stop] = await db
    .select({ id: safetyFlags.id })
    .from(safetyFlags)
    .where(and(eq(safetyFlags.userId, user.id), eq(safetyFlags.stopped, 1), isNull(safetyFlags.acknowledgedAt)))
    .limit(1);
  if (stop) return "safety";
  const [me] = await db.select({ done: users.questionnaireDoneAt }).from(users).where(eq(users.id, user.id));
  if ((await journeyOf(user.id)).way === "centre") return "centre";
  return me?.done ? null : "questions";
}
const WHY = {
  questions: "Please finish the questions first.",
  safety: "Please call your clinic first.",
  centre: "Your centre looks after your plan. You don't need to buy one.",
} as const;

/** The plan that is paid up today, or the last one that ended. */
async function latest(userId: string) {
  const { db } = await getDb();
  const [row] = await db
    .select({ s: subscriptions, plan: subscriptionPlans })
    .from(subscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptionPlans.id, subscriptions.planId))
    .where(eq(subscriptions.userId, userId))
    .orderBy(desc(subscriptions.paidUntil))
    .limit(1);
  if (!row) return null;
  const open = row.s.paidUntil > clock.now();
  return { ...row, state: !open ? ("ended" as const) : row.s.cancelledAt ? ("cancelled" as const) : ("active" as const) };
}

const planDto = (p: typeof subscriptionPlans.$inferSelect) => ({ slug: p.slug, name: { en: p.name, hi: p.nameHi }, months: p.months, pricePaise: p.pricePaise, sample: p.sample });

async function send(req: Request, res: Response) {
  const user = req.user!;
  const now = await latest(user.id);
  const blocked = await whyNot(user);
  const provider = providerFor(user);
  const { db } = await getDb();
  const [offered] = await db.select({ at: signupSaid.updatedAt }).from(signupSaid).where(and(eq(signupSaid.userId, user.id), eq(signupSaid.key, OFFERED)));
  const paid = await db
    .select({ id: payments.id, at: payments.createdAt, takenPaise: payments.takenPaise, test: payments.test })
    .from(payments)
    .where(and(eq(payments.userId, user.id), isNotNull(payments.subscriptionId), eq(payments.outcome, "paid")))
    .orderBy(desc(payments.createdAt));
  res.setHeader("Cache-Control", "no-store");
  res.json({
    plans: blocked ? [] : (await plansFor(seesSamples(user))).map(planDto),
    blocked: blocked ? { why: blocked, words: WHY[blocked] } : null,
    canBuy: !blocked && provider !== null,
    /** Show "What you get" now: it is offered once, by itself. After that it is found in Account. */
    offer: !blocked && provider !== null && !now && !offered,
    /** The whole app stays open with or without a plan (shop/access.ts). */
    everythingOpen: everythingOpen(),
    payments: paid,
    notice: provider?.test ? TEST_NOTICE : null,
    /** active, cancelled (open until paidUntil), ended, or null when there never was one. */
    subscription: now && { state: now.state, plan: planDto(now.plan), startedAt: now.s.startedAt, paidUntil: now.s.paidUntil, test: now.s.test },
  });
}

subscriptionRouter.get("/subscription", patient, send);

/** "What you get" has been shown once. */
subscriptionRouter.post("/subscription/offered", patient, async (req, res) => {
  const user = req.user!;
  await keep({ userId: user.id, clinicId: user.clinicId }, { key: OFFERED, kind: "later", text: "", words: "" });
  res.json({ ok: true });
});

/** Records what the provider said. One open plan at a time, so paying twice at once never makes two. */
export async function settleSubscription(user: { id: string; clinicId: string }, plan: typeof subscriptionPlans.$inferSelect, provider: PayProvider, result: PayResult): Promise<boolean> {
  mustFit(provider, result, { test: provider.test, pricePaise: plan.pricePaise });
  const { db } = await getDb();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from users where id = ${user.id} for update`);
    const now = clock.now();
    let subscriptionId: string | null = null;
    if (result.outcome === "paid") {
      const [open] = await tx.select({ id: subscriptions.id }).from(subscriptions).where(and(eq(subscriptions.userId, user.id), gt(subscriptions.paidUntil, now)));
      if (open) return false;
      const [s] = await tx
        .insert(subscriptions)
        .values({ clinicId: user.clinicId, userId: user.id, planId: plan.id, provider: provider.name, test: provider.test, startedAt: now, paidUntil: addMonths(now, plan.months) })
        .returning({ id: subscriptions.id });
      subscriptionId = s!.id;
    }
    await tx.insert(payments).values({ clinicId: user.clinicId, userId: user.id, subscriptionId, provider: provider.name, reference: result.reference, test: provider.test, outcome: result.outcome, takenPaise: result.takenPaise });
    return true;
  });
}

const OPEN_ALREADY = { error: "You already have a plan." };

subscriptionRouter.post("/subscription", patient, async (req, res) => {
  const user = req.user!;
  const provider = providerFor(user);
  if (!provider) return void res.status(503).json(NOT_OPEN);
  const blocked = await whyNot(user);
  if (blocked) return void res.status(409).json({ error: WHY[blocked], why: blocked });
  const body = (req.body ?? {}) as { plan?: unknown; pretend?: unknown };
  const plan = (await plansFor(seesSamples(user))).find((p) => p.slug === body.plan);
  if (!plan) return void res.status(400).json({ error: "Pick a plan." });
  // Real money only for a plan the company has confirmed and priced.
  if (!provider.test && (plan.sample || plan.pricePaise === null)) return void res.status(503).json(NOT_OPEN);
  const had = await latest(user.id);
  if (had && had.state !== "ended") return void res.status(409).json(OPEN_ALREADY);
  const result = await provider.pay({ key: `${user.id}:${plan.slug}:${had?.s.id ?? "first"}`, amountPaise: plan.pricePaise, pretend: body.pretend === "refused" ? "refused" : "paid" });
  if (!(await settleSubscription(user, plan, provider, result))) return void res.status(409).json(OPEN_ALREADY);
  if (result.outcome === "refused") return void res.status(402).json({ error: "The payment did not go through. You have not been charged." });
  res.status(201);
  await send(req, res);
});

/** Cancelling is one step and always works. The app stays open until the day already paid for. */
const setCancelled = (cancelled: boolean) => async (req: Request, res: Response) => {
  const now = await latest(req.user!.id);
  if (!now || now.state === "ended") return void res.status(409).json({ error: "You have no plan at the moment." });
  const { db } = await getDb();
  if ((now.state === "cancelled") !== cancelled) await db.update(subscriptions).set({ cancelledAt: cancelled ? clock.now() : null }).where(eq(subscriptions.id, now.s.id));
  await send(req, res);
};
subscriptionRouter.post("/subscription/cancel", patient, setCancelled(true));
/** "Keep my plan", for someone who cancelled and changed their mind before it ended. */
subscriptionRouter.post("/subscription/keep", patient, setCancelled(false));
