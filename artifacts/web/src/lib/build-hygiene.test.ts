import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
// @ts-expect-error plain ESM build script without type declarations
import { checkDist, normalizeDistPath, pathProblems } from "../../scripts/check-dist.mjs";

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

// Windows hotfix: path.relative() returns backslash paths on Windows; the old normaliser only replaced PAIRS of
// backslashes, so "models\\secondary\\blazepose-heavy.bin" was never matched there. Both styles are tested on every OS.
test("build hygiene: dist paths are normalised from Windows and POSIX separators alike", () => {
  assert.equal(normalizeDistPath("models\\secondary\\blazepose-heavy.bin"), "models/secondary/blazepose-heavy.bin");
  assert.equal(normalizeDistPath("models/secondary/blazepose-heavy.bin"), "models/secondary/blazepose-heavy.bin");
  assert.equal(normalizeDistPath(".\\models/regional\\hand_landmarker.task"), "models/regional/hand_landmarker.task");
  assert.equal(normalizeDistPath("assets\\\\index.js"), "assets/index.js");
});

test("build hygiene: every path rule fires for Windows-style, POSIX-style and mixed relative paths", () => {
  const cases: [string, string][] = [
    ["benchmark-only model fixture", "models/secondary/blazepose-heavy.bin"],
    ["benchmark-only model fixture", "models/pose_landmarker_lite.task"],
    ["development folder shipped", "zz-devdata/asl/f001.png"],
    ["development folder shipped", "assets/zz-scratch/x.js"],
    ["video file shipped", "media/clip.y4m"],
    ["video file shipped", "media/CLIP.MP4"],
    // Only the approved library folder may hold videos, and only lower-case .mp4 directly inside it.
    ["video file shipped", "exercise-videos/recording.y4m"],
    ["video file shipped", "exercise-videos/private/session.mp4"],
    ["video file shipped", "assets/exercise-videos/x.mp4"],
    ["secret-like file shipped", "config/.env.local"],
    ["secret-like file shipped", "keys/server.pem"],
    ["secret-like file shipped", "credentials-prod.json"],
  ];
  for (const [want, posix] of cases) {
    for (const rel of [posix, posix.replaceAll("/", "\\"), posix.replace("/", "\\")]) {
      const got = (pathProblems(rel) as string[]).join(" | ");
      assert.ok(got.includes(want), `${want} not caught for ${JSON.stringify(rel)}: ${got}`);
    }
  }
  // Shipped, licensed app assets are not flagged in either style.
  for (const ok of ["models/pose_landmarker_full.task", "models/regional/hand_landmarker.task", "models/secondary/movenet/model.json", "assets/index-abc.js", "licenses/model-assets.md", "exercise-videos/wall-push-ups.mp4"]) {
    assert.deepEqual(pathProblems(ok), [], ok);
    assert.deepEqual(pathProblems(ok.replaceAll("/", "\\")), [], ok);
  }
});
