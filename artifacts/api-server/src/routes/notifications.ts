import {
  GetNotificationSettingsResponse,
  ListNotificationsResponse,
  ReadNotificationsBody,
  RunNotificationsResponse,
  SaveNotificationDeviceBody,
  SendTestNotificationResponse,
  UpdateNotificationSettingsBody,
} from "@kynex/api-zod";
import { getDb, schema } from "@kynex/db";
import { and, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { isTestAccount } from "../auth/reset-journey.ts";
import { requireRole, type SignedInUser } from "../auth/sessions.ts";
import { clock } from "../care/time.ts";
import { config } from "../config.ts";
import { offerFor, wantsCentre } from "../notify/offers.ts";
import { choicesFor, enqueue, knownAge, recentSafety, unreadCount } from "../notify/queue.ts";
import { notificationsOn, runKeyMatches, runNotifications } from "../notify/runner.ts";
import { sendDue } from "../notify/sender.ts";
import { isKind, langOf, templateOf } from "../notify/templates.ts";
import { allowedEndpoint, pushReady, validDeviceKeys } from "../notify/web-push.ts";

const { notificationChoices, notificationSettings, notifications, pushDevices, sessions, users } = schema;

/** The wording of the switches. Change it when their words change, so each record says what the patient saw. */
export const NOTIFICATION_WORDING = "2026-12-28";
const LIST_LENGTH = 50;
/** "Not now" is asked about once more after this, then never again. */
const ASK_AGAIN_MS = 7 * 86_400_000;

export const notificationsRouter = Router();

async function listFor(userId: string) {
  const { db } = await getDb();
  const [person] = await db.select({ language: users.language }).from(users).where(eq(users.id, userId));
  const lang = langOf(person?.language ?? "en");
  const rows = await db
    .select()
    .from(notifications)
    .where(and(eq(notifications.userId, userId), isNotNull(notifications.listedAt)))
    .orderBy(desc(notifications.listedAt))
    .limit(LIST_LENGTH);
  return {
    unread: await unreadCount(userId),
    items: rows.flatMap((r) => {
      if (!isKind(r.kind)) return [];
      const t = templateOf(r.kind);
      return [{ id: r.id, kind: r.kind, group: t.group, ...t.list[lang](r.params), link: r.link, at: r.listedAt!.toISOString(), unread: r.readAt === null }];
    }),
  };
}

/** Offers are for adults only (a promotion aimed at a child is not allowed); an unknown age counts as a child. */
async function isAdult(userId: string): Promise<boolean> {
  return ((await knownAge(userId, clock.now())) ?? 0) >= 18;
}

async function settingsFor(user: SignedInUser) {
  const { db } = await getDb();
  const now = clock.now();
  const [device] = await db.select({ id: pushDevices.id }).from(pushDevices).where(eq(pushDevices.loginSessionId, user.sessionId)).limit(1);
  const [saved] = await db.select().from(notificationSettings).where(eq(notificationSettings.userId, user.id));
  const choices = await choicesFor(user.id);
  const publicKey = pushReady()?.publicKey ?? null;
  const offersAllowed = await isAdult(user.id);
  // Nothing about offers next to a safety message, and nothing for a child.
  const offersNow = notificationsOn() && offersAllowed && !(await recentSafety(user.id, now));
  const [answered] = offersNow
    ? await db.select({ id: notificationChoices.id }).from(notificationChoices).where(and(eq(notificationChoices.userId, user.id), eq(notificationChoices.purpose, "offers"))).limit(1)
    : [];

  // Home may ask once the first session is finished; after "Not now", once more a week later, then never.
  let ask: "none" | "first" | "finish" = "none";
  if (publicKey && choices.care && !device) {
    const [done] = await db.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.patientId, user.id), eq(sessions.status, "completed"))).limit(1);
    if (saved?.saidYes) ask = "finish";
    else if (done && (!saved?.notNowCount || (saved.notNowCount === 1 && saved.askedAt !== null && now.getTime() - saved.askedAt.getTime() >= ASK_AGAIN_MS))) ask = "first";
  }
  return {
    on: notificationsOn(),
    publicKey,
    ...choices,
    offersAllowed,
    deviceSaved: !!device,
    saidYes: !!saved?.saidYes,
    ask,
    inviteOffers: offersNow && !choices.offers && !answered,
    offer: offersNow && choices.offers ? offerFor(saved?.hiddenOffers ?? [], await wantsCentre(user.id)) : null,
  };
}

notificationsRouter.get("/me/notifications", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(ListNotificationsResponse.parse(await listFor(req.user!.id)));
});

notificationsRouter.post("/me/notifications/read", requireRole("patient"), async (req, res) => {
  const body = ReadNotificationsBody.safeParse(req.body ?? {});
  if (!body.success) return void res.status(400).json({ error: "Please try again." });
  const { db } = await getDb();
  const ids = body.data.ids;
  if (!ids || ids.length) {
    await db
      .update(notifications)
      .set({ readAt: clock.now() })
      .where(and(eq(notifications.userId, req.user!.id), isNotNull(notifications.listedAt), isNull(notifications.readAt), ids ? inArray(notifications.id, ids) : undefined));
  }
  res.json(ListNotificationsResponse.parse(await listFor(req.user!.id)));
});

notificationsRouter.get("/me/notification-settings", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(GetNotificationSettingsResponse.parse(await settingsFor(req.user!)));
});

notificationsRouter.put("/me/notification-settings", requireRole("patient"), async (req, res) => {
  const body = UpdateNotificationSettingsBody.safeParse(req.body);
  if (!body.success) return void res.status(400).json({ error: "Check what you chose and try again." });
  const me = req.user!;
  if (body.data.offers && !(await isAdult(me.id))) return void res.status(403).json({ error: "Offers are only for people aged 18 or over." });
  const before = await choicesFor(me.id);
  const { ask, hideOffer, language, ...rest } = body.data;
  const change = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined)) as Partial<typeof before>;
  if (ask === "yes") change.care = true;
  const { db } = await getDb();
  await db.transaction(async (tx) => {
    if (language) await tx.update(users).set({ language }).where(eq(users.id, me.id));
    if (!ask && !hideOffer && !Object.keys(change).length) return;
    await tx
      .insert(notificationSettings)
      .values({ userId: me.id, clinicId: me.clinicId, ...before, ...change, updatedAt: clock.now() })
      .onConflictDoUpdate({ target: notificationSettings.userId, set: { ...change, updatedAt: clock.now() } });
    if (ask === "yes") await tx.update(notificationSettings).set({ saidYes: true, askedAt: clock.now() }).where(eq(notificationSettings.userId, me.id));
    if (ask === "not_now") await tx.update(notificationSettings).set({ notNowCount: sql`${notificationSettings.notNowCount} + 1`, askedAt: clock.now() }).where(eq(notificationSettings.userId, me.id));
    if (hideOffer) {
      await tx
        .update(notificationSettings)
        .set({ hiddenOffers: sql`array_append(array_remove(${notificationSettings.hiddenOffers}, ${hideOffer}::text), ${hideOffer}::text)` })
        .where(eq(notificationSettings.userId, me.id));
    }
    for (const purpose of ["care", "updates", "offers"] as const) {
      const granted = change[purpose];
      if (granted === undefined) continue;
      await tx.insert(notificationChoices).values({ clinicId: me.clinicId, userId: me.id, purpose, granted, version: NOTIFICATION_WORDING, createdAt: clock.now() });
    }
  });
  res.json(GetNotificationSettingsResponse.parse(await settingsFor(me)));
});

notificationsRouter.post("/me/notification-devices", requireRole("patient"), async (req, res) => {
  const body = SaveNotificationDeviceBody.safeParse(req.body);
  if (!body.success || !allowedEndpoint(body.data.endpoint) || !validDeviceKeys(body.data.p256dh, body.data.auth)) {
    return void res.status(400).json({ error: "This browser's notification address isn't one Kynex can use." });
  }
  const me = req.user!;
  const now = clock.now();
  const { db } = await getDb();
  // One address per sign-in; and a browser used by someone else before now belongs to the person signed in.
  await db.delete(pushDevices).where(and(eq(pushDevices.loginSessionId, me.sessionId), ne(pushDevices.endpoint, body.data.endpoint)));
  const mine = { clinicId: me.clinicId, userId: me.id, loginSessionId: me.sessionId, channel: "web" as const, p256dh: body.data.p256dh, auth: body.data.auth, updatedAt: now };
  await db
    .insert(pushDevices)
    .values({ ...mine, endpoint: body.data.endpoint })
    .onConflictDoUpdate({ target: pushDevices.endpoint, set: mine });
  res.status(204).end();
});

notificationsRouter.delete("/me/notification-devices", requireRole("patient"), async (req, res) => {
  const { db } = await getDb();
  await db.delete(pushDevices).where(eq(pushDevices.loginSessionId, req.user!.sessionId));
  res.status(204).end();
});

/** To the patient's own phones only. In production only the listed test accounts may use it (this fork has no open testing). */
notificationsRouter.post("/me/notifications/test", requireRole("patient"), async (req, res) => {
  if (config.isProduction && !isTestAccount(req.user!.mobile)) return void res.status(404).json({ error: "Not found" });
  const me = req.user!;
  const key = `test:${randomUUID()}`;
  await enqueue({ userId: me.id, clinicId: me.clinicId, kind: "test", key });
  const { db } = await getDb();
  const mine = () => db.select({ status: notifications.status, reason: notifications.reason }).from(notifications).where(and(eq(notifications.userId, me.id), eq(notifications.dedupeKey, key)));
  await sendDue(undefined, { userId: me.id });
  let [row] = await mine();
  // The minute's own run may be sending something of theirs, or this test itself: give it a moment.
  for (let i = 0; i < 20 && (row?.status === "waiting" || row?.status === "sending"); i += 1) {
    await new Promise((r) => setTimeout(r, 250));
    await sendDue(undefined, { userId: me.id });
    [row] = await mine();
  }
  const outcome = row?.status === "sent" ? "sent" : row?.reason === "no_device" || row?.reason === "push_not_set_up" ? row.reason : "failed";
  res.json(SendTestNotificationResponse.parse({ outcome }));
});

/** The scheduled job wakes the server and calls this. Without the right key it looks like a page that isn't there. */
notificationsRouter.post("/notifications/run", async (req, res) => {
  if (!runKeyMatches(req.get("x-kynex-run-key"))) return void res.status(404).json({ error: "Not found" });
  res.json(RunNotificationsResponse.parse(await runNotifications()));
});
