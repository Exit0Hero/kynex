/**
 * Local development database guard (7 Dec 2026). PGlite must never be opened by two processes at once: on 7 Dec a
 * second server instance opened `.local-db` while an orphaned one still had it open, and the database was left
 * unopenable ("could not locate a valid checkpoint record"). The lock file sits next to the data directory
 * (`<dir>.lock`) and records the owning process. A lock left by a process that no longer exists is replaced.
 * Development only: production uses PostgreSQL (DATABASE_URL), which handles concurrent connections itself.
 */
import fs from "node:fs";
import os from "node:os";

export class LocalDbLockedError extends Error {
  constructor(
    readonly dir: string,
    readonly pid: number,
  ) {
    super(
      `The local database ${dir} is already open by process ${pid} (another Kynex server?). ` +
        `Stop that server first (node artifacts/api-server/scripts/dev-stop.mjs), or start this one with a different LOCAL_DB_DIR.`,
    );
    this.name = "LocalDbLockedError";
  }
}

export interface LockInfo {
  pid: number;
  host: string;
  startedAt: string;
}

export const lockPathFor = (dir: string) => `${dir.replace(/[\/]+$/, "")}.lock`;
export const stopPathFor = (dir: string) => `${dir.replace(/[\/]+$/, "")}.stop`;

/** True when a process with this id exists (signal 0 tests without signalling; EPERM still means it exists). */
export function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === "EPERM";
  }
}

export function readLock(dir: string): LockInfo | null {
  try {
    return JSON.parse(fs.readFileSync(lockPathFor(dir), "utf8")) as LockInfo;
  } catch {
    return null;
  }
}

/** Takes the lock for `dir` or throws LocalDbLockedError. Returns a release function (idempotent). */
export function acquireLocalDbLock(dir: string, log: (m: string) => void = console.warn): () => void {
  const file = lockPathFor(dir);
  const info: LockInfo = { pid: process.pid, host: os.hostname(), startedAt: new Date().toISOString() };
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      fs.writeFileSync(file, JSON.stringify(info), { flag: "wx" });
      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        const now = readLock(dir);
        if (now?.pid === process.pid) fs.rmSync(file, { force: true });
      };
      process.once("exit", release);
      return release;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      const held = readLock(dir);
      if (held && processAlive(held.pid)) throw new LocalDbLockedError(dir, held.pid);
      log(`Removing a stale local database lock (process ${held?.pid ?? "unknown"} is no longer running).`);
      fs.rmSync(file, { force: true });
    }
  }
  throw new Error(`Could not take the local database lock ${file}.`);
}
