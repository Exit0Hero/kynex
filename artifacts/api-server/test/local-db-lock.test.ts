/**
 * Local development database guard (CAMERA_ROADMAP.md, 7 Dec 2026 operational note): one process per data directory;
 * a lock from a process that no longer exists is replaced; the lock is released on close.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { LocalDbLockedError, lockPathFor } from "@kynex/db";
import { acquireLocalDbLock } from "../../../lib/db/src/local-lock.ts";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kynex-lock-"));
const dir = path.join(tmp, "db");

test("a second holder is refused while the first process lives; a dead holder's lock is replaced; release removes it", async () => {
  // A separate process takes the lock and stays alive.
  const holder = spawn(process.execPath, ["-e", `require("fs").writeFileSync(${JSON.stringify(lockPathFor(dir))}, JSON.stringify({pid: process.pid, host: "x", startedAt: ""}), {flag: "wx"}); setInterval(() => {}, 1000);`], { stdio: "ignore" });
  for (let i = 0; i < 50 && !fs.existsSync(lockPathFor(dir)); i++) await new Promise((r) => setTimeout(r, 50));
  assert.throws(() => acquireLocalDbLock(dir, () => {}), LocalDbLockedError);
  // The holder dies without cleaning up (as a hard kill): its lock is stale and is replaced.
  holder.kill("SIGKILL");
  await new Promise((r) => holder.once("exit", r));
  const logs: string[] = [];
  const release = acquireLocalDbLock(dir, (m) => logs.push(m));
  assert.match(logs[0] ?? "", /stale/);
  assert.equal(JSON.parse(fs.readFileSync(lockPathFor(dir), "utf8")).pid, process.pid);
  // The same process cannot open it twice either.
  assert.throws(() => acquireLocalDbLock(dir, () => {}), LocalDbLockedError);
  release();
  assert.equal(fs.existsSync(lockPathFor(dir)), false);
  fs.rmSync(tmp, { recursive: true, force: true });
});
