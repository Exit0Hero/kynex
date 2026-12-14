import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extended } from "@kynex/motion-experimental";
import type { PoseFrame } from "@kynex/motion";
import { decodeExtended, drawExtended, encodeExtended, REGION_CLASSES, SCHEMA_IDS, type Ctx2D, type RegionClass } from "./extended.ts";
import { LAB_FORMAT, LAB_FORMAT_V2, summarise, toCsv, toJson, type LabFrame, type LabMeta } from "./session.ts";
import { RegionalEngine, type RegionalTransport } from "../regional/engine.ts";
import type { FromRegional, ToRegional } from "../regional/regional.worker.ts";

/** Upright front-facing synthetic pose (normalised image + world), all landmarks visible. */
function pose(t = 1000): PoseFrame {
  const P: [number, number][] = [];
  const set = (i: number, x: number, y: number) => { P[i] = [x, y]; };
  set(0, 0.5, 0.15); set(1, 0.51, 0.13); set(2, 0.52, 0.13); set(3, 0.53, 0.13); set(4, 0.49, 0.13); set(5, 0.48, 0.13); set(6, 0.47, 0.13); set(7, 0.54, 0.15); set(8, 0.46, 0.15); set(9, 0.51, 0.18); set(10, 0.49, 0.18);
  set(11, 0.58, 0.28); set(12, 0.42, 0.28); set(13, 0.62, 0.42); set(14, 0.38, 0.42); set(15, 0.63, 0.55); set(16, 0.37, 0.55);
  set(17, 0.64, 0.58); set(18, 0.36, 0.58); set(19, 0.635, 0.59); set(20, 0.365, 0.59); set(21, 0.625, 0.57); set(22, 0.375, 0.57);
  set(23, 0.55, 0.55); set(24, 0.45, 0.55); set(25, 0.56, 0.72); set(26, 0.44, 0.72); set(27, 0.56, 0.9); set(28, 0.44, 0.9); set(29, 0.555, 0.92); set(30, 0.445, 0.92); set(31, 0.57, 0.93); set(32, 0.43, 0.93);
  return { t, aspect: 4 / 3, image: P.map(([x, y]) => ({ x, y, z: 0, visibility: 0.99 })), world: P.map(([x, y]) => ({ x: (x - 0.5) * 1.8, y: (y - 0.55) * 1.8, z: 0, visibility: 0.99 })) };
}
/** 21-point hand around a wrist (normalised image), crop-normalised version for a given roi. */
const handAt = (wx: number, wy: number, size = 0.15) => Array.from({ length: 21 }, (_, j) => ({ x: wx + ((j % 5) - 2) * size * 0.2, y: wy + Math.floor(j / 5) * size * 0.2 + 0.01, z: 0 }));

function fakeCtx() {
  const calls: string[] = [];
  const ctx: Ctx2D = { save: () => calls.push("save"), restore: () => calls.push("restore"), beginPath: () => calls.push("begin"), closePath: () => calls.push("close"), moveTo: () => calls.push("move"), lineTo: () => calls.push("line"), stroke: () => calls.push("stroke"), fill: () => calls.push("fill"), arc: () => calls.push("arc"), setLineDash: (d) => calls.push(`dash:${d.length}`), strokeStyle: "", fillStyle: "", lineWidth: 1, globalAlpha: 1 };
  return { ctx, calls };
}

test("extended frame: encode keeps only available points with provenance; decode restores ids, kinds and regions", () => {
  const snap = new extended.AnatomyGraph().update({ t: 1000, frameW: 640, frameH: 480, pose: pose() });
  const x = encodeExtended(snap, "full");
  assert.equal(x.pts.length % 6, 0);
  assert.deepEqual(x.c, [33, snap.counts.derived, snap.counts.estimated, 0]);
  const pts = decodeExtended(x);
  assert.equal(pts.length, snap.counts.detected + snap.counts.derived + snap.counts.estimated);
  assert.equal(new Set(pts.map((p) => p.id)).size, pts.length, "no duplicate identifiers");
  const k = pts.find((p) => p.id === "body.left_knee")!;
  assert.equal(k.kind, "detected"); assert.equal(k.source, "mp-pose"); assert.equal(k.region, "body");
  assert.equal(pts.find((p) => p.id === "trunk.t8_level_est")!.region, "estimated");
  assert.equal(pts.find((p) => p.id === "pelvis.mid_hip")!.region, "derived");
  assert.equal(pts.find((p) => p.id === "body.left_heel")!.region, "foot");
  assert.ok(x.w.length > 0 && x.w.length % 4 === 0, "pose-world estimates of derived / estimated points stored");
  // A recording whose id list differs (older / newer schema): unknown ids are skipped, never guessed.
  const shifted = decodeExtended(x, ["not.a.real.id", ...SCHEMA_IDS]);
  assert.ok(shifted.every((p) => extended.SCHEMA_BY_ID.has(p.id)));
  assert.deepEqual(decodeExtended(undefined), []);
});

test("regional rendering: detected filled, derived ring, estimated dashed diamond; hidden regions not drawn", () => {
  const snap = new extended.AnatomyGraph().update({ t: 1000, frameW: 640, frameH: 480, pose: pose() });
  const pts = decodeExtended(encodeExtended(snap, "full"));
  const geom = { ox: 0, oy: 0, dw: 640, dh: 480, mirror: false, dpr: 1 };
  const all = fakeCtx();
  const n = drawExtended(all.ctx, pts, geom, new Set(REGION_CLASSES));
  assert.equal(n, pts.length);
  assert.ok(all.calls.includes("fill"), "detected points filled");
  assert.ok(all.calls.includes("dash:2"), "estimated points dashed");
  const onlyBody = fakeCtx();
  const nb = drawExtended(onlyBody.ctx, pts, geom, new Set<RegionClass>(["body"]));
  assert.equal(nb, pts.filter((p) => p.region === "body").length);
  assert.ok(!onlyBody.calls.includes("dash:2"), "estimated hidden");
  assert.equal(drawExtended(fakeCtx().ctx, pts, geom, new Set()), 0);
});

const meta = (format: LabMeta["format"]): LabMeta => ({ format, id: "x", createdAt: "2026-12-10T00:00:00Z", exercise: null, mirrored: false, aspect: 4 / 3, engine: "experimental", switches: "{}", appBuild: "test", durationMs: 200, limitations: [] });
const frame = (t: number, v: number | null, x?: LabFrame["x"]): LabFrame => ({ t, img: [], wld: null, suspect: [], view: "front", viewConfidence: 0.9, available: true, p: { "left knee flexion": v }, why: [], ...(x ? { x } : {}) });

test("backward compatibility: Phase 5 (v1) frames without extended data still summarise and export", () => {
  const v1 = [frame(0, 10), frame(33, 20), frame(66, 30), frame(99, 25)];
  const s = summarise(v1, "left knee flexion");
  assert.equal(s.availability, 1); assert.ok(s.peakRate! > 0);
  assert.ok(s.filteredPeakRate !== undefined, "new analytics computed for old recordings too");
  const csv = toCsv(v1, ["left knee flexion"]);
  assert.ok(csv.startsWith("t_ms,view,view_confidence,measurement_available,suspect_joints,left knee flexion,"), "v1 CSV header unchanged");
  const j = JSON.parse(toJson(meta(LAB_FORMAT), v1));
  assert.equal(j.format, "kynex-movement-lab/1"); assert.equal(j.frames.length, 4);
});

test("extended recordings (v2): CSV adds mode and identifier counts; JSON keeps extended frames and metadata", () => {
  const snap = new extended.AnatomyGraph().update({ t: 1000, frameW: 640, frameH: 480, pose: pose() });
  const x = encodeExtended(snap, "lower");
  const v2 = [frame(0, 10, x), frame(33, 12, x)];
  const csv = toCsv(v2, ["left knee flexion"]).split("\n");
  assert.equal(csv[0], "t_ms,view,view_confidence,measurement_available,suspect_joints,tracking_mode,detected_now,derived_now,estimated_now,detected_beyond_pose_model,left knee flexion,unavailable_reasons");
  assert.ok(csv[1]!.includes(`,lower,33,${x.c[1]},${x.c[2]},0,10,`));
  const m = { ...meta(LAB_FORMAT_V2), extended: { schemaIds: [...SCHEMA_IDS], counts: extended.countsOf(), modes: ["lower"], models: [], coordinateSystems: ["image-norm"] } };
  const j = JSON.parse(toJson(m, v2));
  assert.equal(j.format, "kynex-movement-lab/2"); assert.equal(j.extended.schemaIds.length, extended.SCHEMA.length);
  assert.deepEqual(decodeExtended(j.frames[0].x, j.extended.schemaIds).length, decodeExtended(x).length);
});

test("analytics: raw and filtered peak rates are both reported; a single-frame spike is identified, not clamped", () => {
  const fr: LabFrame[] = Array.from({ length: 40 }, (_, i) => frame(i * 33, 40 + 10 * Math.sin(i / 5)));
  fr[20] = frame(660, 120);
  const s = summarise(fr, "left knee flexion");
  assert.ok(s.peakRate! > 2000, "raw peak unclamped");
  assert.equal(s.peakCause, "spike"); assert.ok(s.spikes! >= 1);
  assert.ok(s.filteredPeakRate! < 200);
});

/* ----------------------------------------------------------- regional engine ----------------------------------------------------------- */
function fakeWorker() {
  const sent: ToRegional[] = [];
  let onMsg: (m: FromRegional) => void = () => undefined, onFail: (m: string) => void = () => undefined;
  let terminated = 0;
  const transport: RegionalTransport = { post: (m) => sent.push(m), onMessage: (cb) => { onMsg = cb; }, onFailure: (cb) => { onFail = cb; }, terminate: () => { terminated++; } };
  return { transport, sent, reply: (m: FromRegional) => onMsg(m), fail: (m: string) => onFail(m), get terminated() { return terminated; } };
}
const fakeBitmap = () => ({ close() {} }) as unknown as ImageBitmap;
const flush = () => new Promise((r) => setTimeout(r, 0));

test("regional engine: loads on mode change, dispatches crops (small hands, full-body view), maps results to the full frame, attaches to this person", async () => {
  const w = fakeWorker();
  const grabbed: extended.Roi[] = [];
  const eng = new RegionalEngine(() => w.transport, { base: "", grab: async (_s, r) => { grabbed.push(r); return fakeBitmap(); }, heapMB: () => null });
  eng.setMode("upper", 0);
  assert.deepEqual(w.sent.map((m) => `${m.type}:${"kind" in m ? m.kind : ""}`), ["load:mp-hand"]);
  w.reply({ type: "loaded", kind: "mp-hand", ms: 12 });
  const p = pose(100);
  eng.onPrimaryFrame(p, {} as CanvasImageSource, 640, 480, 100);
  await flush();
  const infer = w.sent.find((m) => m.type === "infer") as Extract<ToRegional, { type: "infer" }>;
  assert.ok(infer, "dispatched");
  assert.equal(infer.images.length, 2, "one crop per visible wrist"); assert.equal(infer.numHands, 2, "constant: changing it rebuilds the graph");
  assert.equal(grabbed.length, 2);
  // Model answer in CROP coordinates for the left-wrist crop: the wrist at the crop point that maps to the pose wrist.
  const roiL = grabbed[0]!;
  const lw = p.image[15]!;
  const crop = handAt(lw.x, lw.y).map((q) => extended.frameToCrop(q, roiL, 640, 480));
  const pack = (a: { x: number; y: number; z?: number }[]) => new Float32Array(a.flatMap((q) => [q.x, q.y, q.z ?? 0]));
  w.reply({ type: "result", id: infer.id, kind: "mp-hand", inferMs: 30, perImage: [{ hands: [{ image: pack(crop), world: null, handedness: "Left", score: 0.9 }] }, { hands: [] }] });
  const s = eng.onPrimaryFrame(p, {} as CanvasImageSource, 640, 480, 140);
  assert.equal(s.hands[0]!.side, "left"); assert.equal(s.hands[0]!.method, "pose-wrist");
  const tip = s.points.get("hand.left_middle_tip")!;
  assert.equal(tip.source, "mp-hand"); assert.equal(tip.available, true);
  assert.ok(Math.abs(s.points.get("body.left_wrist")!.alternatives![0]!.x - (lw.x + (0 - 2) * 0.15 * 0.2)) < 1e-4, "crop result mapped back to the full frame");
  assert.ok(s.counts.beyondPose > 0);
  assert.equal(eng.models(140).find((m) => m.kind === "mp-hand")!.results, 1);
});

test("regional engine: stale results expire, a crashed worker fails in-flight work, repeated failures disable, end() cleans up", async () => {
  const w = fakeWorker();
  // Deterministic clock on the test's own timeline. Without it the engine timed worker replies (and the requests it
  // pipelines from them) with the real process clock: once the process had run > ~0.6 s (Windows start-up), the
  // pipelined request was stamped "after" the synthetic frames below, the interval rule blocked new requests and the
  // test's errors went to a request no longer tracked, so the model stayed "ready". The app uses one clock throughout.
  let clk = 0;
  const eng = new RegionalEngine(() => w.transport, { base: "", grab: async () => fakeBitmap(), heapMB: () => null, clock: () => clk, scheduler: { maxConsecutiveFailures: 2 }, graph: { maxAgeMs: { "mp-hand": 300 } } });
  eng.setMode("hands", 0);
  w.reply({ type: "loaded", kind: "mp-hand", ms: 5 });
  const p = pose(0);
  eng.onPrimaryFrame(p, {} as CanvasImageSource, 640, 480, 0); await flush();
  const first = w.sent.find((m) => m.type === "infer") as Extract<ToRegional, { type: "infer" }>;
  clk = 30; // the result arrives 30 ms later
  w.reply({ type: "result", id: first.id, kind: "mp-hand", inferMs: 20, perImage: [{ hands: [{ image: new Float32Array(handAt(p.image[15]!.x, p.image[15]!.y).flatMap((q) => [q.x, q.y, 0])), world: null, handedness: "Left", score: 0.9 }] }] });
  // No new result for 400 ms: the old one is not shown as current.
  clk = 400;
  const later = eng.onPrimaryFrame({ ...p, t: 400 }, null, 640, 480, 400);
  assert.equal(later.points.get("hand.left_index_tip")!.status, "stale");
  // Worker crash while a request is in flight.
  clk = 500;
  eng.onPrimaryFrame({ ...p, t: 500 }, {} as CanvasImageSource, 640, 480, 500); await flush();
  w.fail("boom");
  assert.equal(eng.scheduler.status["mp-hand"].state, "failed");
  assert.match(eng.scheduler.status["mp-hand"].reason!, /worker failed: boom/);
  assert.equal(w.terminated, 1, "dead worker released");
  // Retry recreates the worker and reloads; two inference errors in a row disable the model (core continues).
  clk = 600;
  eng.retry("mp-hand", 600);
  assert.ok(w.sent.filter((m) => m.type === "load").length >= 2);
  w.reply({ type: "loaded", kind: "mp-hand", ms: 5 });
  let lastId = -1;
  for (const [i, t] of [700, 1000].entries()) {
    clk = t;
    eng.onPrimaryFrame({ ...p, t }, {} as CanvasImageSource, 640, 480, t); await flush();
    const inf = w.sent.filter((m) => m.type === "infer").at(-1) as Extract<ToRegional, { type: "infer" }>;
    // Each error must answer a request that is actually outstanding (a reply to an unknown id is ignored by design).
    assert.ok(inf.id > lastId, `frame ${t} dispatched a new request`); lastId = inf.id;
    assert.equal(eng.scheduler.status["mp-hand"].inFlight, true, `request for frame ${t} in flight`);
    clk = t + 40;
    w.reply({ type: "error", id: inf.id, kind: "mp-hand", message: "bad frame" });
    assert.equal(eng.scheduler.status["mp-hand"].consecutiveFailures, i + 1, "each error counted once");
  }
  assert.equal(eng.scheduler.status["mp-hand"].state, "disabled");
  clk = 1300;
  const s = eng.onPrimaryFrame({ ...p, t: 1300 }, {} as CanvasImageSource, 640, 480, 1300);
  assert.equal(s.points.get("body.left_knee")!.available, true, "core body tracking unaffected");
  eng.end();
  assert.equal(eng.hands, null); assert.equal(w.terminated, 2);
});

test("regional engine: switching to core drops regional results at once and asks nothing more of the worker", () => {
  const w = fakeWorker();
  const eng = new RegionalEngine(() => w.transport, { base: "", grab: async () => fakeBitmap(), heapMB: () => null });
  eng.setMode("extended", 0);
  w.reply({ type: "loaded", kind: "mp-hand", ms: 5 }); w.reply({ type: "loaded", kind: "mp-face", ms: 5 });
  eng.hands = { t: 0, hands: [], mirrored: false }; eng.face = { t: 0, image: null, matrix: null };
  eng.setMode("core", 10);
  assert.equal(eng.hands, null); assert.equal(eng.face, null);
  const before = w.sent.length;
  eng.onPrimaryFrame(pose(20), {} as CanvasImageSource, 640, 480, 20);
  assert.equal(w.sent.filter((m, i) => i >= before && m.type === "infer").length, 0);
});

test("experimental account restriction: /lab is registered only for test-account patients, and the Lab is lazy-loaded", () => {
  const app = readFileSync(new URL("../../App.tsx", import.meta.url), "utf8");
  assert.match(app, /\{patient && user\.testAccount && \(\s*<Route path="\/lab">/);
  assert.match(app, /lazy\(\(\) => import\("\.\/pages\/lab\/MovementLabPage\.tsx"\)/);
  const page = readFileSync(new URL("../../pages/lab/MovementLabPage.tsx", import.meta.url), "utf8");
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(page), "the Lab page uploads nothing");
});

test("hands mode: full-frame VIDEO tracker, downscaled, monotonic timestamps; one stable hand turns palm search off; a lost hand turns it back on", async () => {
  const w = fakeWorker();
  const sizes: ({ w: number; h: number } | undefined)[] = [];
  const logs: string[] = [];
  let clock = 0;
  const eng = new RegionalEngine(() => w.transport, { base: "", grab: async (_s, _r, resize) => { sizes.push(resize); return fakeBitmap(); }, heapMB: () => null, log: (a, d) => logs.push(`${a}: ${d}`), clock: () => clock });
  eng.setMode("hands", 0); w.reply({ type: "loaded", kind: "mp-hand", ms: 5 });
  const p = { ...pose(0), image: pose(0).image.map((q, i) => (i === 15 || i === 16 ? { ...q, visibility: 0.3 } : q)) }; // close-up: wrists unreliable
  const one = new Float32Array(handAt(0.5, 0.5).flatMap((q) => [q.x, q.y, 0]));
  let lastTs = -1, answered = 0;
  for (let k = 0; k < 40; k++) {
    clock = 100 + k * 100;
    eng.onPrimaryFrame({ ...p, t: clock }, {} as CanvasImageSource, 1280, 960, clock, 60); await flush();
    const open = (w.sent.filter((x) => x.type === "infer") as Extract<ToRegional, { type: "infer" }>[]).slice(answered);
    for (const m of open) {
      answered++;
      assert.equal(m.track, true); assert.equal(m.images.length, 1);
      assert.ok(m.ts! > lastTs, "strictly increasing timestamps"); lastTs = m.ts!;
      // 0-2.4 s: one hand found; 2.5-2.9 s: nothing; then one hand again.
      const found = k < 25 || k > 32; // 0-2.4 s one hand; 2.5-3.2 s none (> 500 ms); then one hand again
      clock += 30;
      w.reply({ type: "result", id: m.id, kind: "mp-hand", inferMs: 28, perImage: [{ hands: found ? [{ image: one, world: null, handedness: "Left", score: 0.9 }] : [] }] });
      await flush();
    }
  }
  assert.deepEqual(sizes.find(Boolean), { w: 640, h: 480 }, "1280x960 scaled to a 640 long side");
  assert.equal(eng.handStrategy, "track");
  assert.ok(logs.some((l) => l.includes("1 hand")), logs.join(" | "));
  assert.ok(logs.some((l) => l.includes("2 hands (hand lost")), logs.join(" | "));
  const infers = w.sent.filter((x) => x.type === "infer") as Extract<ToRegional, { type: "infer" }>[];
  assert.ok(infers.some((m) => m.numHands === 1) && infers.at(-1)!.numHands !== undefined);
});

test("hand strategy: crops for small hands in a full-body view, full-frame tracker for big hands or no visible forearm", () => {
  const eng = new RegionalEngine(() => fakeWorker().transport, { base: "", grab: async () => fakeBitmap(), heapMB: () => null });
  eng.setMode("extended", 0);
  const p = pose(0);
  assert.equal(eng.chooseHandStrategy(p, 640, 480), "crops"); // forearm ~62 px: hand ~9% of the long side
  const big = { ...p, image: p.image.map((q, i) => (i === 13 ? { ...q, y: 0.2 } : q)) }; // forearm 0.35 of the height
  assert.equal(eng.chooseHandStrategy(big, 640, 480), "track");
  const noArms = { ...p, image: p.image.map((q, i) => ([13, 14, 15, 16].includes(i) ? { ...q, visibility: 0.1 } : q)) };
  assert.equal(eng.chooseHandStrategy(noArms, 640, 480), "track");
  eng.setMode("hands", 10);
  assert.equal(eng.chooseHandStrategy(p, 640, 480), "track");
});

test("regional delegate 'auto': a slow GPU is measured then replaced by CPU; GPU load failure and lost context fall back to CPU", async () => {
  const w = fakeWorker();
  const logs: string[] = [];
  let clock = 0;
  const eng = new RegionalEngine(() => w.transport, { base: "", delegate: "auto", grab: async () => fakeBitmap(), heapMB: () => null, log: (a, d) => logs.push(`${a}: ${d}`), clock: () => clock });
  eng.setMode("hands", 0);
  assert.equal((w.sent[0] as Extract<ToRegional, { type: "load" }>).delegate, "GPU");
  w.reply({ type: "loaded", kind: "mp-hand", ms: 5 });
  const p = { ...pose(0), image: pose(0).image.map((q, i) => (i === 15 || i === 16 ? { ...q, visibility: 0.3 } : q)) };
  const run = async (n: number, ms: number) => { for (let i = 0; i < n; i++) { clock += 200; eng.onPrimaryFrame({ ...p, t: clock }, {} as CanvasImageSource, 640, 480, clock, 60); await flush(); const m = w.sent.filter((x) => x.type === "infer").at(-1) as Extract<ToRegional, { type: "infer" }> | undefined; if (m && !(m as { done?: boolean }).done) { (m as { done?: boolean }).done = true; clock += 10; w.reply({ type: "result", id: m.id, kind: "mp-hand", inferMs: ms, perImage: [{ hands: [] }] }); await flush(); } } };
  await run(12, 190); // software GPU: slow
  assert.equal(eng.delegateOf["mp-hand"], "CPU");
  const reload = w.sent.filter((x) => x.type === "load").at(-1) as Extract<ToRegional, { type: "load" }>;
  assert.equal(reload.delegate, "CPU");
  w.reply({ type: "loaded", kind: "mp-hand", ms: 5 });
  await run(14, 30);
  assert.ok(logs.some((l) => /CPU kept \(CPU 30 ms vs GPU 190 ms\)/.test(l)), logs.join(" | "));
  // GPU load failure -> CPU at once.
  const w2 = fakeWorker();
  const e2 = new RegionalEngine(() => w2.transport, { base: "", delegate: "GPU", grab: async () => fakeBitmap(), heapMB: () => null });
  e2.setMode("hands", 0);
  w2.reply({ type: "load-error", kind: "mp-hand", message: "WebGL unavailable" });
  assert.equal(e2.delegateOf["mp-hand"], "CPU"); assert.equal((w2.sent.at(-1) as Extract<ToRegional, { type: "load" }>).delegate, "CPU");
  // Lost GPU context during inference -> CPU reload, not a counted model failure.
  const w3 = fakeWorker();
  const e3 = new RegionalEngine(() => w3.transport, { base: "", delegate: "GPU", grab: async () => fakeBitmap(), heapMB: () => null });
  e3.setMode("hands", 0); w3.reply({ type: "loaded", kind: "mp-hand", ms: 5 });
  e3.onPrimaryFrame({ ...p, t: 1000 }, {} as CanvasImageSource, 640, 480, 1000, 60); await flush();
  const inf = w3.sent.filter((x) => x.type === "infer").at(-1) as Extract<ToRegional, { type: "infer" }>;
  w3.reply({ type: "error", id: inf.id, kind: "mp-hand", message: "WebGL context lost" });
  assert.equal(e3.delegateOf["mp-hand"], "CPU"); assert.equal(e3.scheduler.status["mp-hand"].failures, 0);
});

test("regional models are not run when the pose says their result would be below the size rules", async () => {
  const w = fakeWorker();
  const logs: string[] = [];
  const eng = new RegionalEngine(() => w.transport, { base: "", grab: async () => fakeBitmap(), heapMB: () => null, log: (a, d) => logs.push(`${a}: ${d}`) });
  eng.setMode("extended", 0); w.reply({ type: "loaded", kind: "mp-hand", ms: 5 }); w.reply({ type: "loaded", kind: "mp-face", ms: 5 });
  const tiny = pose(100); // at 160x120 the forearm is ~16 px and the eyes ~5 px apart
  eng.onPrimaryFrame(tiny, {} as CanvasImageSource, 160, 120, 100); await flush();
  assert.equal(w.sent.filter((m) => m.type === "infer").length, 0, "nothing sent");
  assert.ok(logs.some((l) => /mp-hand: too small/.test(l)) && logs.some((l) => /mp-face: too small/.test(l)));
  eng.onPrimaryFrame({ ...tiny, t: 400 }, {} as CanvasImageSource, 1280, 960, 400); await flush();
  assert.ok(w.sent.filter((m) => m.type === "infer").length >= 1, "resumes when large enough");
  assert.equal(eng.chooseHandStrategy(tiny, 160, 120), "skip");
});

test("regional engine: camera restart reloads models lost to a worker crash, at most 3 times; other failures untouched", async () => {
  const w = fakeWorker();
  const eng = new RegionalEngine(() => w.transport, { base: "", grab: async () => fakeBitmap(), heapMB: () => null });
  eng.setMode("hands", 0);
  w.reply({ type: "loaded", kind: "mp-hand", ms: 5 });
  assert.deepEqual(eng.recoverAfterWorkerCrash(10), [], "nothing to recover");
  for (let i = 1; i <= 4; i++) {
    w.fail(`crash ${i}`);
    assert.equal(eng.scheduler.status["mp-hand"].state, "failed");
    const handLoads = () => w.sent.filter((m) => m.type === "load" && m.kind === "mp-hand").length;
    const handLoadsBefore = handLoads();
    const rec = eng.recoverAfterWorkerCrash(100 * i);
    if (i <= 3) {
      assert.ok(rec.includes("mp-hand"));
      assert.equal(handLoads(), handLoadsBefore + 1, "hand model reloaded in a new worker");
      w.reply({ type: "loaded", kind: "mp-hand", ms: 5 });
      assert.equal(eng.scheduler.status["mp-hand"].state, "ready");
    } else {
      assert.deepEqual(rec, [], "a worker that keeps crashing stays failed");
      assert.match(eng.scheduler.status["mp-hand"].reason!, /worker failed: crash 4/);
    }
  }
  // A model LOAD failure is not a crash: not auto-retried.
  const w2 = fakeWorker();
  const e2 = new RegionalEngine(() => w2.transport, { base: "", grab: async () => fakeBitmap(), heapMB: () => null });
  e2.setMode("hands", 0);
  w2.reply({ type: "load-error", kind: "mp-hand", message: "404" });
  assert.equal(e2.scheduler.status["mp-hand"].state, "failed");
  assert.deepEqual(e2.recoverAfterWorkerCrash(50), []);
});

test("regional engine: hands mode tracks and reports hands on frames where the pose model finds no body", async () => {
  const w = fakeWorker();
  const eng = new RegionalEngine(() => w.transport, { base: "", grab: async () => fakeBitmap(), heapMB: () => null, clock: () => 0 });
  eng.setMode("hands", 0);
  w.reply({ type: "loaded", kind: "mp-hand", ms: 5 });
  eng.onPrimaryFrame(null, {} as CanvasImageSource, 640, 480, 0); await flush();
  const inf = w.sent.find((m) => m.type === "infer") as Extract<ToRegional, { type: "infer" }> | undefined;
  assert.ok(inf, "full-frame hand tracking is dispatched without a body");
  w.reply({ type: "result", id: inf!.id, kind: "mp-hand", inferMs: 20, perImage: [{ hands: [{ image: new Float32Array(handAt(0.5, 0.5).flatMap((q) => [q.x, q.y, 0])), world: null, handedness: "Right", score: 0.95 }] }] });
  const s = eng.onPrimaryFrame(null, {} as CanvasImageSource, 640, 480, 30);
  const hand = [...s.points.values()].filter((p) => p.source === "mp-hand" && p.status === "observed");
  assert.ok(hand.length >= 21, `hand points observed without a pose (got ${hand.length})`);
  assert.equal([...s.points.values()].filter((p) => p.source === "mp-pose" && p.status === "observed").length, 0, "no pose points invented");
});
