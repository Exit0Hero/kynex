import { timingSafeEqual } from "node:crypto";
import { planNotifications } from "./planner.ts";
import { why } from "./queue.ts";
import { BUDGET_MS, sendDue, type RunResult } from "./sender.ts";
import { pushReady } from "./web-push.ts";

/** What one look did. `problems`: parts of Kynex that could not be read, so something may be missing. */
export type Run = RunResult & { on: boolean; problems: number };
let running: Promise<Run> | undefined;

/** The master switch. While it is off nothing is planned or sent, and the app shows no notification screens at all. */
export const notificationsOn = () => process.env.KYNEX_PUSH === "on";

/** Finds what is due and sends it. Calls that overlap share one run. */
export function runNotifications(): Promise<Run> {
  if (!notificationsOn()) return Promise.resolve({ on: false, sent: 0, skipped: 0, waiting: 0, failed: 0, more: false, problems: 0 });
  running ??= (async () => {
    const started = performance.now();
    const problems = await planNotifications();
    // Finding takes part of the time, but some is always kept for sending.
    const budgetMs = Math.max(BUDGET_MS / 4, BUDGET_MS - (performance.now() - started));
    return { on: true, ...(await sendDue(pushReady(), { budgetMs })), problems };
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
  setInterval(() => void runNotifications().catch((err) => console.error("Notifications:", why(err))), 60_000).unref();
}

/** Only the scheduled job knows this key (KYNEX_NOTIFY_RUN_KEY, at least 32 characters). */
export function runKeyMatches(given: string | undefined): boolean {
  const key = process.env.KYNEX_NOTIFY_RUN_KEY;
  if (!key || key.length < 32 || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}
