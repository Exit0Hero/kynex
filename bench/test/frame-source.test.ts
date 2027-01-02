// Guards against the picture mix-up found on 1 Jan 2027: see bench/results/2027-01-01-extraction-integrity.
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { FrameSource, sha256 } from "../camera/frame-source.ts";
import { changed, mixedUp } from "../camera/verify-extraction.ts";
const BENCH = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Two videos whose pictures have the same names, and a browser that never asks twice for the same address. */
function setup(t: { after: (f: () => void) => void }) {
  const root = mkdtempSync(join(tmpdir(), "kx-fs-")); t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const v of ["a", "b"]) { mkdirSync(join(root, v)); for (const f of ["f00001.jpg", "f00002.jpg"]) writeFileSync(join(root, v, f), `${v} ${f}`); }
  const s = new FrameSource(), cache = new Map<string, Buffer>();
  const get = (url: string) => { if (!cache.has(url)) cache.set(url, s.serve(url)!); return cache.get(url)!; };
  return { root, s, get };
}
test("a browser that caches by address still gets each video's own pictures", (t) => {
  const { root, s, get } = setup(t), urls = new Set<string>();
  for (const v of ["a", "b", "a"]) {
    s.open(join(root, v), sha256(v));
    for (const f of ["f00001.jpg", "f00002.jpg"]) { const u = s.url(f); assert.ok(!urls.has(u), "address used before"); urls.add(u); const got = get(u); assert.equal(got.toString(), `${v} ${f}`); s.check(f, sha256(got), 4, 3); }
    assert.equal(s.proof(["f00001.jpg", "f00002.jpg"]).videoSha256, sha256(v));
  }
});
test("the old fault (a picture of the previous video) stops the run", (t) => {
  const { root, s, get } = setup(t);
  s.open(join(root, "a"), sha256("a")); const stale = get(s.url("f00001.jpg"));
  s.open(join(root, "b"), sha256("b"));
  assert.throws(() => s.check("f00001.jpg", sha256(stale), 4, 3), /WRONG PICTURE/);
});
test("an earlier video's address is refused, and so are odd paths", (t) => {
  const { root, s } = setup(t);
  s.open(join(root, "a"), sha256("a")); const old = s.url("f00001.jpg"); s.open(join(root, "b"), sha256("b"));
  for (const u of [old, "/frame/f00001.jpg", "/frame/../a/f00001.jpg", `${s.url("..")}/a`]) assert.equal(s.serve(u), null, u);
});
test("no proof unless every picture was checked once, in one shape", (t) => {
  const { root, s } = setup(t), h = (f: string) => sha256(readFileSync(join(root, "a", f)));
  assert.throws(() => s.open(join(root, "a"), "a name is not a hash"));
  s.open(join(root, "a"), sha256("a")); s.check("f00001.jpg", h("f00001.jpg"), 4, 3);
  assert.throws(() => s.proof(["f00001.jpg", "f00002.jpg"]), /1 of 2/);
  assert.throws(() => s.check("f00001.jpg", h("f00001.jpg"), 4, 3), /twice/);
  assert.throws(() => s.check("f00002.jpg", h("f00002.jpg"), 3, 4), /shape/);
});
test("saved readings: shared pictures, changing shapes and moved bodies are found", () => {
  const f = (x: number, a = 1.5) => [0, a, ...Array(33 * 5).fill(x)];
  assert.deepEqual(mixedUp(new Map([["a", [f(1), f(2), f(3)]], ["b", [f(1), f(2), f(3)]]])), ["b = a x3"]);
  assert.deepEqual(mixedUp(new Map([["a", [f(1), f(2, 1.6)]], ["b", [f(4), [0]]]])), ["a changes picture shape"]);
  assert.deepEqual(changed([f(0.5), f(0.5), [0]], [f(0.52), f(0.6), f(0.5)]), [1, 2]);
});
test("no bench tool that reads several videos loads pictures any other way", () => {
  // Allowed without frame-source.ts, each for a stated reason:
  const why: Record<string, string> = {
    "camera/extract.mjs": "one VIDEO, new browser each time", "camera/extract-live.mjs": "one VIDEO, new browser each time",
    "camera/popup-demo.mjs": "one VIDEO, pictures for a screenshot only",
    "camera/adaptive-composite.mjs": "one fixed pair of videos per browser; each address always means the same picture",
  };
  const walk = (d: string): string[] => readdirSync(join(BENCH, d), { withFileTypes: true }).flatMap((e) => (e.name === "node_modules" || e.name === "out" || e.name === "results" ? [] : e.isDirectory() ? walk(`${d}${e.name}/`) : /\.(mjs|cjs|js|ts|mts)$/.test(e.name) ? [`${d}${e.name}`] : []));
  const files = walk(""), fixed = new Set(["camera/extract-batch.mjs", "camera/edet-real.mjs", "camera/pipeline-cost.mjs"]);
  for (const f of files) {
    if (f === "camera/frame-source.ts" || f.startsWith("test/")) continue;
    const src = readFileSync(join(BENCH, f), "utf8"), byName = /\.src\s*=\s*[`"'][^`"']*(\$\{|\.(jpg|png))/.test(src);
    assert.ok(!byName || f in why, `${f} loads pictures by name: use frame-source.ts`);
    if (fixed.delete(f)) { assert.equal(byName, false, f); assert.match(src, /source\.check\(/, f); }
  }
  assert.equal(fixed.size, 0, "a corrected tool is missing");
  for (const f of ["camera/extract.mjs", "camera/extract-live.mjs", "camera/popup-demo.mjs"]) assert.doesNotMatch(readFileSync(join(BENCH, f), "utf8"), /process\.env\.LIST/, `${f} now reads several videos`);
});
// The real chain, when a Chrome is named (PLAYWRIGHT_DIR and CHROME, as for extract-batch.mjs): two different videos with
// equally named pictures through one page must carry two different, correct proofs.
test("real browser: two videos through one page", { skip: !(process.env.CHROME && process.env.PLAYWRIGHT_DIR) && "set CHROME and PLAYWRIGHT_DIR" }, (t) => {
  const root = mkdtempSync(join(tmpdir(), "kx-real-")); t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const c of ["red", "blue"]) execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", `color=${c}:s=320x240:d=1:r=15`, join(root, `${c}.mp4`)]);
  const list = join(root, "list.tsv"), out = join(root, "out"); writeFileSync(list, ["red", "blue"].map((c) => `${c}\t${join(root, `${c}.mp4`)}`).join("\n"));
  const r = spawnSync(process.execPath, [join(BENCH, "camera/extract-batch.mjs")], { env: { ...process.env, LIST: list, OUT: out, FPS: "15" }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const m = ["red", "blue"].map((c) => JSON.parse(gunzipSync(readFileSync(join(out, `${c}.pf.json.gz`))).toString()).meta);
  assert.equal(m[0].videoSha256, sha256(readFileSync(join(root, "red.mp4")))); assert.equal(m[1].videoSha256, sha256(readFileSync(join(root, "blue.mp4"))));
  assert.notEqual(m[0].picturesSha256, m[1].picturesSha256); assert.equal(m[1].pictures, m[1].frames);
});
