import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// 31 Dec 2026: series.ts loaded first crashed ("Cannot access 'EpisodeFinder' before initialization").
test("every measurement file can be the first one loaded", () => {
  const dir = new URL("../src/measurement/", import.meta.url);
  for (const f of readdirSync(fileURLToPath(dir)).filter((x) => x.endsWith(".ts")))
    assert.doesNotThrow(() => execFileSync(process.execPath, ["--input-type=module", "-e", `await import(${JSON.stringify(new URL(f, dir).href)})`], { stdio: "pipe" }), f);
});
