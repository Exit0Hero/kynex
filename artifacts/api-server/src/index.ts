import fs from "node:fs";
import net from "node:net";
import { closeDb, getDb, LocalDbLockedError, localDbDir, stopPathFor } from "@kynex/db";
import { createApp, errorHandler } from "./app.ts";
import { config } from "./config.ts";
import { listen } from "./listen.ts";
import { startNotifications } from "./notify/runner.ts";
import { prepareDatabase } from "./setup.ts";
import { attachWebApp } from "./web.ts";

const localDb = !process.env.DATABASE_URL;

/** True when nothing is listening on the port (checked before the database is opened). */
function portFree(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = net.createServer();
    probe.once("error", () => resolve(false));
    probe.once("listening", () => probe.close(() => resolve(true)));
    probe.listen(port, "0.0.0.0");
  });
}

// 7 Dec 2026 guard: a second copy must stop before it touches the local database. Check the port first, then take the
// database lock (lib/db local-lock.ts) before any table is read or written.
if (localDb && !(await portFree(config.port))) {
  console.error(`Port ${config.port} is already in use: another copy of Kynex (or another program) is still running. Stop it first, then start again.`);
  process.exit(1);
}
if (localDb) {
  try {
    await getDb();
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}

// Create or update the tables and test accounts before taking visitors. If the database
// can't be reached, still start, so the status page can show what's wrong.
try {
  await prepareDatabase();
} catch (err) {
  if (err instanceof LocalDbLockedError) {
    console.error(err.message);
    process.exit(1);
  }
  console.error("Database setup failed:", err);
}

const app = createApp();
await attachWebApp(app);
app.use(errorHandler);

let server: Awaited<ReturnType<typeof listen>>;
try {
  server = await listen(app, config.port);
  console.log(`Kynex ${config.isProduction ? "production" : "development"} server on http://localhost:${config.port}`);
  startNotifications();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  await closeDb().catch(() => {});
  process.exit(1);
}

/** Graceful stop: no new connections, close the database (releases the local lock), then exit. */
let stopping = false;
async function shutdown(reason: string): Promise<void> {
  if (stopping) return;
  stopping = true;
  console.log(`Stopping (${reason})...`);
  const force = setTimeout(() => process.exit(1), 10_000);
  force.unref();
  server.closeAllConnections?.();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  try {
    await closeDb();
    console.log("Database closed. Stopped.");
  } catch (err) {
    console.error("Database close failed:", err);
  }
  process.exit(0);
}
for (const sig of ["SIGINT", "SIGTERM", "SIGBREAK"] as const) process.on(sig, () => void shutdown(sig));

// Local development: a stop request file next to the database (scripts/dev-stop.mjs) asks for a graceful stop. Windows
// cannot deliver SIGINT to a background process, and a hard kill skips closing the database.
if (localDb && !config.isProduction) {
  const stopFile = stopPathFor(localDbDir());
  fs.rmSync(stopFile, { force: true });
  setInterval(() => {
    if (fs.existsSync(stopFile)) {
      fs.rmSync(stopFile, { force: true });
      void shutdown("stop request");
    }
  }, 500).unref();
}
