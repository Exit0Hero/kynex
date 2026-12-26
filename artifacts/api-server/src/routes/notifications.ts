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
import { and, desc, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { Router } from "express";
import { randomUUID } from "node:crypto";
import { ageOn } from "../auth/age.ts";
import { openTesting } from "../auth/open-testing.ts";
import { requireRole, type SignedInUser } from "../auth/sessions.ts";
import { clock } from "../care/time.ts";
import { config } from "../config.ts";
import { choicesFor, enqueue, sendDue, unreadCount } from "../notify/queue.ts";
import { runKeyMatches, runNotifications } from "../notify/runner.ts";
import { isKind, langOf, templateOf } from "../notify/templates.ts";
import { allowedEndpoint, pushReady, validDeviceKeys } from "../notify/web-push.ts";

const { notificationChoices, notificationSettings, notifications, pushDevices, users } = schema;

/** The wording of the two switches. Change it when their words change, so each record says what the patient saw. */
export const NOTIFICATION_WORDING = "2026-12-26-draft";
const LIST_LENGTH = 50;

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
  const { db } = await getDb();
  const [person] = await db.select({ dateOfBirth: users.dateOfBirth }).from(users).where(eq(users.id, userId));
  return !!person?.dateOfBirth && (ageOn(person.dateOfBirth, clock.now()) ?? 0) >= 18;
}

async function settingsFor(user: SignedInUser) {
  const { db } = await getDb();
  const [device] = await db.select({ id: pushDevices.id }).from(pushDevices).where(eq(pushDevices.loginSessionId, user.sessionId)).limit(1);
  return { publicKey: pushReady()?.publicKey ?? null, ...(await choicesFor(user.id)), offersAllowed: await isAdult(user.id), deviceSaved: !!device };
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
  const change = Object.fromEntries(Object.entries(body.data).filter(([, v]) => v !== undefined)) as Partial<typeof before>;
  const { db } = await getDb();
  await db.transaction(async (tx) => {
    await tx
      .insert(notificationSettings)
      .values({ userId: me.id, clinicId: me.clinicId, ...before, ...change, updatedAt: clock.now() })
      .onConflictDoUpdate({ target: notificationSettings.userId, set: { ...change, updatedAt: clock.now() } });
    for (const purpose of ["care", "offers"] as const) {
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

/** To the patient's own phones only, and never once real patients use Kynex (open testing off, in production). */
notificationsRouter.post("/me/notifications/test", requireRole("patient"), async (req, res) => {
  if (config.isProduction && !openTesting()) return void res.status(404).json({ error: "Not found" });
  const me = req.user!;
  const key = `test:${randomUUID()}`;
  await enqueue({ userId: me.id, clinicId: me.clinicId, kind: "test", key });
  await sendDue();
  const { db } = await getDb();
  const [row] = await db.select({ status: notifications.status, reason: notifications.reason }).from(notifications).where(and(eq(notifications.userId, me.id), eq(notifications.dedupeKey, key)));
  const outcome = row?.status === "sent" ? "sent" : row?.reason === "no_device" || row?.reason === "push_not_set_up" ? row.reason : "failed";
  res.json(SendTestNotificationResponse.parse({ outcome }));
});

/** The scheduled job wakes the server and calls this. Without the right key it looks like a page that isn't there. */
notificationsRouter.post("/notifications/run", async (req, res) => {
  if (!runKeyMatches(req.get("x-kynex-run-key"))) return void res.status(404).json({ error: "Not found" });
  res.json(RunNotificationsResponse.parse(await runNotifications()));
});
