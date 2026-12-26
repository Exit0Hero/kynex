/**
 * Wakes Kynex so that reminders go out on time. Replit runs this every 5 minutes; it asks the app to send what
 * is due, writes one line about it, and stops. Nothing to install.
 *
 * Its two Secrets: KYNEX_APP_URL (the app's address) and KYNEX_NOTIFY_RUN_KEY (the same key as in the app).
 * It never writes the key, the address or anything about a patient.
 */
import { pathToFileURL } from "node:url";

const TIMING = {
  /** One call: waking a sleeping app, and up to 40 seconds of sending. */
  callMs: 100_000,
  /** All of it stops before the next run starts. */
  totalMs: 270_000,
  /** Waits before the second and third try. */
  retryMs: [5_000, 20_000],
};

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** The page to call, or what is wrong with the Secrets. */
function settings({ KYNEX_APP_URL, KYNEX_NOTIFY_RUN_KEY }) {
  const key = KYNEX_NOTIFY_RUN_KEY?.trim();
  if (!KYNEX_APP_URL?.trim() || !key) return { problem: "a Secret is missing. This project needs KYNEX_APP_URL and KYNEX_NOTIFY_RUN_KEY." };
  // A key with a stray character inside can't be sent at all.
  if (key.length < 32 || !/^[\x21-\x7e]+$/.test(key)) return { problem: "KYNEX_NOTIFY_RUN_KEY is too short or was not copied whole." };
  let url;
  try {
    url = new URL("/api/notifications/run", KYNEX_APP_URL.trim());
  } catch {
    return { problem: "KYNEX_APP_URL is not a web address. It should start with https://" };
  }
  const here = url.protocol === "http:" && url.hostname === "127.0.0.1"; // trying it out on one computer
  if (url.protocol !== "https:" && !here) return { problem: "KYNEX_APP_URL must start with https://" };
  return { url, key };
}

/** One call. `again`: worth another try. */
async function callOnce(url, key, ms) {
  let res;
  try {
    // A redirect is not followed, so the key only ever goes to the address in the Secret.
    res = await fetch(url, { method: "POST", headers: { "x-kynex-run-key": key }, redirect: "manual", signal: AbortSignal.timeout(ms) });
    if (res.status === 200) {
      const result = await res.json().catch(() => null);
      if (typeof result?.on === "boolean" && typeof result.sent === "number") return { result };
      return { problem: "the address answered, but it is not the newest Kynex. Check KYNEX_APP_URL, and publish the app again." };
    }
    await res.body?.cancel();
  } catch (err) {
    const slow = err?.name === "TimeoutError";
    return { again: true, problem: slow ? "Kynex took too long to answer." : "Kynex could not be reached. Check KYNEX_APP_URL, and that the app is published." };
  }
  if (res.status === 404) return { problem: "Kynex did not accept the key. KYNEX_NOTIFY_RUN_KEY must be the same in both projects, and the app published after it was added." };
  if (res.status >= 300 && res.status < 400) return { problem: "that address sends visitors on to another one. Put the app's final address in KYNEX_APP_URL." };
  return { again: res.status === 429 || res.status >= 500, problem: `Kynex answered with an error (${res.status}).` };
}

/** Does the whole job. Returns { ok, line }: whether it worked, and the one line for the log. */
export async function run(env = process.env, timing = TIMING) {
  const failed = (problem) => ({ ok: false, line: `FAILED: ${problem}` });
  const { url, key, problem } = settings(env);
  if (problem) return failed(problem);

  const started = performance.now();
  const left = () => timing.totalMs - (performance.now() - started);
  const sum = { sent: 0, waiting: 0, skipped: 0, failed: 0, problems: 0 };
  let tries = 0;
  while (true) {
    const { result, again, problem } = await callOnce(url, key, Math.max(1, Math.min(timing.callMs, left())));
    if (!result) {
      const pause = timing.retryMs[tries];
      if (!again || pause === undefined || left() <= pause) return failed(problem);
      tries += 1;
      await wait(pause);
      continue;
    }
    if (!result.on) return { ok: true, line: "OK: Kynex is awake, but notifications are switched off there (KYNEX_PUSH)." };
    for (const k of Object.keys(sum)) sum[k] += Number(result[k]) || 0;
    // Only when there is time for a whole call.
    if (result.more && left() > timing.callMs) continue;

    const seconds = Math.round((performance.now() - started) / 1000);
    const counts = `sent ${sum.sent}, for later ${sum.waiting}, not needed ${sum.skipped}, not delivered ${sum.failed}, ${seconds} s`;
    if (sum.problems) return failed(`part of Kynex could not be read, so some reminders may be missing (${counts}). The app's own log says which.`);
    return { ok: true, line: `OK: ${counts}${result.more ? ". The rest goes in the next run" : ""}` };
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ok, line } = await run();
  console.log(line);
  // Replit sends an alert when a run does not end well.
  process.exitCode = ok ? 0 : 1;
}
