import { timingSafeEqual } from "node:crypto";
import { planNotifications } from "./planner.ts";
import { sendDue, type RunResult } from "./queue.ts";
import { pushReady } from "./web-push.ts";

let running: Promise<RunResult> | undefined;

/** The master switch. While it is off nothing is planned or sent, and the app shows no notification screens at all. */
export const notificationsOn = () => process.env.KYNEX_PUSH === "on";

/** Finds what is due and sends it. Calls that overlap share one run. */
export function runNotifications(): Promise<RunResult> {
  running ??= (async () => {
    await planNotifications();
    return sendDue();
  })().finally(() => (running = undefined));
  return running;
}

/**
 * Looks once a minute while the server is awake. On Replit "autoscale" the server sleeps when nobody uses the
 * app, so a scheduled job must also call POST /api/notifications/run (see docs/NOTIFICATIONS.md).
 */
export function startNotifications(): void {
  if (!notificationsOn()) return;
  if (!pushReady()) console.warn("Notifications: KYNEX_PUSH is on but the keys are missing or not valid, so no phone will be contacted.");
  setInterval(() => void runNotifications().catch((err) => console.error("Notifications:", err instanceof Error ? err.message : err)), 60_000).unref();
}

/** Only the scheduled job knows this key (KYNEX_NOTIFY_RUN_KEY, at least 32 characters). */
export function runKeyMatches(given: string | undefined): boolean {
  const key = process.env.KYNEX_NOTIFY_RUN_KEY;
  if (!key || key.length < 32 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}
