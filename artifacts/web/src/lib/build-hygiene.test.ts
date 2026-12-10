import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error plain ESM build script without type declarations
import { checkDist } from "../../scripts/check-dist.mjs";

test("build hygiene: development media, secrets and unlicensed models are caught; a clean dist passes", () => {
  const d = mkdtempSync(join(tmpdir(), "kynex-dist-"));
  try {
    mkdirSync(join(d, "assets")); writeFileSync(join(d, "assets", "index.js"), "console.log('app')");
    assert.deepEqual(checkDist(d), []);
    mkdirSync(join(d, "zz-devdata", "asl"), { recursive: true }); writeFileSync(join(d, "zz-devdata", "asl", "f001.png"), "x");
    writeFileSync(join(d, "clip.y4m"), "x"); writeFileSync(join(d, ".env.local"), "X=1");
    writeFileSync(join(d, "assets", "leak.js"), 'const c = { TEST_SIGN_IN_CODE: "246810" }; fetch("/zz-devdata/x")');
    mkdirSync(join(d, "models", "regional"), { recursive: true }); writeFileSync(join(d, "models", "regional", "hand_landmarker.task"), "x");
    mkdirSync(join(d, "models", "secondary"), { recursive: true }); writeFileSync(join(d, "models", "secondary", "blazepose-heavy.bin"), "x");
    const p = (checkDist(d) as string[]).join(" | ");
    for (const want of ["development folder shipped", "video file shipped", "secret-like file shipped", "test sign-in code value", "development data path", "without licenses/model-assets.md", "benchmark-only model fixture"]) assert.ok(p.includes(want), `${want} not caught: ${p}`);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
