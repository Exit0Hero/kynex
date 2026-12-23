// Camera remediation (10 Dec 2026): regression tests for the setup and guidance modules (FIX-01, FIX-02, FIX-03, FIX-08).
// UNIT / SIMULATED: synthetic sensor readings, synthetic pictures and synthetic tracking timelines. Physical phones pending.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_TARGET, LevelGate, MoveWatch, platformOf, readingOf, screenUp, type Gravity, type LevelTarget } from "./level.ts";
import { lossCause, TrackingGuide } from "./guidance.ts";
import { assessQuality, qualityAdvice } from "./image-quality.ts";
import { placementFor, placementLines } from "./placement.ts";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const G = 9.81;
const rad = (d: number) => (d * Math.PI) / 180;
/** Android-convention reading for a phone rolled `roll` deg (top leaning left +) and pitched `pitch` deg (screen back +). */
function device(roll: number, pitch: number, angle = 0): Gravity {
  // "Up" in the screen frame, then rotated back into the device frame for the screen angle.
  const up = { x: G * Math.cos(rad(pitch)) * Math.sin(rad(roll)), y: G * Math.cos(rad(pitch)) * Math.cos(rad(roll)), z: G * Math.sin(rad(pitch)) };
  const r = rad(angle), c = Math.round(Math.cos(r)), n = Math.round(Math.sin(r));
  // inverse of screenUp's rotation
  return { x: up.x * c + up.y * n, y: up.y * c - up.x * n, z: up.z };
}
const vertical: LevelTarget = { ...DEFAULT_TARGET, pitchDeg: [-8, 8] };
const floor: LevelTarget = { ...DEFAULT_TARGET, pitchDeg: [-5, 25] };

test("FIX-03: signed roll and pitch survive portrait, both landscapes and upside-down, on Android and iOS", () => {
  for (const angle of [0, 90, 180, 270]) {
    for (const platform of ["android", "ios"] as const) {
      const raw = device(12, -7, angle);
      const a = platform === "ios" ? { x: -raw.x, y: -raw.y, z: -raw.z } : raw; // iOS reports the opposite sign
      const r = readingOf(screenUp(a, angle, platform))!;
      assert.ok(Math.abs(r.roll - 12) < 0.5 && Math.abs(r.pitch + 7) < 0.5, `${platform} ${angle}: ${JSON.stringify(r)}`);
    }
  }
  assert.equal(platformOf("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"), "ios");
  assert.equal(platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), "ios", "iPadOS reports as a Mac with touch");
  assert.equal(platformOf("Mozilla/5.0 (Linux; Android 14; Pixel 8)"), "android");
});

test("FIX-03: the old folded roll read a phone turned 80 deg as 10 deg from upright; the new reading does not", () => {
  const r = readingOf(screenUp(device(80, 0), 0, "android"))!;
  assert.ok(Math.abs(r.roll - 80) < 0.5);
  const gate = new LevelGate(vertical, 0);
  let aligned = false;
  for (let t = 0; t < 5000; t += 50) aligned ||= gate.update(screenUp(device(80, 0), 0, "android"), t).status.state === "aligned";
  assert.equal(aligned, false, "no false alignment at a clearly wrong orientation");
});

test("FIX-03: directional hints point the right way", () => {
  const hint = (roll: number, pitch: number, t = vertical) => new LevelGate(t, 0).update(screenUp(device(roll, pitch), 0, "android"), 0).status.hint;
  assert.equal(hint(15, 0), "tilt-right", "top leaning left: turn it right");
  assert.equal(hint(-15, 0), "tilt-left");
  assert.equal(hint(0, -20), "tilt-back", "screen facing down: tilt it back");
  assert.equal(hint(0, 20), "tilt-forward");
  assert.equal(hint(0, 75), "stand-up", "lying flat");
  assert.equal(hint(0, 15, floor), null, "a floor phone leaning back 15 deg is fine for a standing exercise");
});

test("FIX-03: dwell + hysteresis: noisy readings around the edge do not flicker, the confirmation fires once", () => {
  const gate = new LevelGate(vertical, 0);
  let flips = 0, confirms = 0, prev = "";
  let seed = 3;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
  // 2 s adjusting (12 deg), then 20 s held at 3.5 deg roll with +/- 3 deg sensor noise at 60 Hz (crosses the 4 deg edge).
  for (let t = 0; t < 22000; t += 16) {
    const roll = t < 2000 ? 12 : 3.5 + r() * 6;
    const u = gate.update(screenUp(device(roll, r() * 4), 0, "android"), t);
    if (u.confirmed) confirms++;
    if (u.status.state !== prev) { flips++; prev = u.status.state; }
  }
  assert.equal(confirms, 1, "one sound / vibration");
  assert.ok(flips <= 2, `state changes ${flips}`);
  // Lost only after a sustained move past the wider band; then a new alignment confirms again.
  for (let t = 22000; t < 24000; t += 16) gate.update(screenUp(device(15, 0), 0, "android"), t);
  assert.equal(gate.isAligned, false);
  let again = 0;
  for (let t = 24000; t < 26000; t += 16) if (gate.update(screenUp(device(0, 0), 0, "android"), t).confirmed) again++;
  assert.equal(again, 1);
});

test("FIX-03: no sensor = a clear state (manual continue), never a permanent block", () => {
  const gate = new LevelGate(vertical, 0);
  assert.equal(gate.idle(1000), null, "still finding out");
  assert.equal(gate.idle(1600)?.state, "no-sensor");
});

test("FIX-03: during the exercise a knock does not interrupt; a real move is reported once", () => {
  const w = new MoveWatch();
  w.reset({ roll: 0, pitch: 0, flat: false });
  const events: string[] = [];
  for (let t = 0; t < 20000; t += 50) {
    const knock = t > 3000 && t < 3500 ? 30 : 0; // 0.5 s knock
    const moved = t > 8000 && t < 14000 ? 35 : 0; // phone slid
    const e = w.update({ roll: knock + moved, pitch: 0, flat: false }, t);
    if (e) events.push(e);
  }
  assert.deepEqual(events, ["moved", "settled"]);
});

/* ---------------- FIX-08 ---------------- */

test("FIX-08: a continuous 2-minute tracking loss is not incessant speech (1 line + at most 1 reminder)", () => {
  const g = new TrackingGuide();
  const said: string[] = [];
  for (let t = 0; t < 5000; t += 100) g.update({ ok: true, cause: null }, t);
  for (let t = 5000; t < 125000; t += 100) {
    const u = g.update({ ok: false, cause: "absent" }, t);
    if (u.say) said.push(`${t}:${u.say.en}`);
  }
  assert.equal(said.length, 2, said.join(" | "));
  assert.ok(Number(said[0]!.split(":")[0]) >= 7500, "silent for the first 2.5 s");
});

test("FIX-08: short interruptions are silent; a new episode after real recovery may speak again", () => {
  const g = new TrackingGuide();
  let n = 0;
  for (let t = 0; t < 60000; t += 100) {
    const lost = t % 6000 < 1500; // 1.5 s gaps every 6 s
    if (g.update({ ok: !lost, cause: lost ? "absent" : null }, t).say) n++;
  }
  assert.equal(n, 0);
  const h = new TrackingGuide();
  const lines: number[] = [];
  for (let t = 0; t < 40000; t += 100) {
    const lost = (t >= 1000 && t < 8000) || (t >= 20000 && t < 30000);
    if (h.update({ ok: !lost, cause: lost ? "out-of-frame" : null, edges: ["bottom"] }, t).say) lines.push(t);
  }
  assert.equal(lines.length, 2, JSON.stringify(lines));
  assert.equal(h.episodes, 2);
});

test("FIX-08: a flickering cause or spurious one-second detections do not produce a stream of lines (browser-demo regression)", () => {
  // As seen in the browser demo: a close-up hand flickering between "absent", "out of frame" and "low confidence", with
  // short spurious detections that pass for tracking (~1 s).
  const g = new TrackingGuide();
  const said: number[] = [];
  for (let t = 0; t < 90000; t += 100) {
    const spuriousOk = t % 11000 < 1200;
    const cause = (["absent", "out-of-frame", "low-confidence"] as const)[Math.floor(t / 4000) % 3]!;
    if (g.update({ ok: spuriousOk, cause: spuriousOk ? null : cause, edges: ["bottom"] }, t).say) said.push(t);
  }
  assert.ok(said.length <= 2, `lines at ${said.join(", ")}`);
  assert.equal(g.episodes, 1, "spurious detections did not start new episodes");
  assert.equal(lossCause({ framesArriving: false, person: false, dark: false, outOfFrame: false, lowConfidence: false }), "camera");
  assert.equal(lossCause({ framesArriving: true, person: false, dark: true, outOfFrame: false, lowConfidence: false }), "low-light");
  assert.equal(lossCause({ framesArriving: true, person: true, dark: false, outOfFrame: false, lowConfidence: true }), "low-confidence");
});

/* ---------------- FIX-02 ---------------- */

function picture(fn: (x: number, y: number) => number, w = 64, h = 48) {
  const g = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) g[y * w + x] = Math.max(0, Math.min(255, fn(x, y)));
  return { g, w, h };
}
const FIX = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test-fixtures", "quality");

test("FIX-02: on real development frames: sharp is fine, heavy blur and haze give lens advice; dark and backlight are told", () => {
  const load = (n: string) => readFileSync(join(FIX, `${n}-160x120.gray`));
  for (const n of ["squats-sharp", "asl-sharp"]) assert.equal(qualityAdvice(assessQuality(load(n), 160, 120)), null, n);
  for (const n of ["squats-blur8", "asl-blur8", "squats-haze"]) assert.match(qualityAdvice(assessQuality(load(n), 160, 120))!.en, /wipe the/, n);
  const dark = picture((x) => 20 + 10 * Math.sign(Math.sin(x)), 160, 120);
  assert.ok(assessQuality(dark.g, dark.w, dark.h).dark);
  const back = picture((x, y) => (x >= 48 && x < 112 && y >= 30 && y < 90 ? 70 + (x % 5) * 8 : 235), 160, 120);
  assert.ok(assessQuality(back.g, back.w, back.h).backlit);
});

/* ---------------- FIX-01 ---------------- */

test("FIX-01: placement depends on the exercise: standing full body low, lying on the floor in landscape, upper body at table height", () => {
  const stand = placementFor({ position: "standing", view: "front" }, "full");
  assert.equal(stand.mount, "floor");
  assert.equal(stand.orientation, "portrait");
  assert.ok(stand.pitchDeg[1] >= 15, "a floor phone may lean back");
  assert.equal(placementFor({ position: "supine", view: "side" }, "full").orientation, "landscape");
  assert.equal(placementFor({ position: "standing", view: "front" }, "upper").mount, "table");
  assert.equal(placementFor({ position: "seated", view: "front" }, "upper").mount, "table");
  assert.notEqual(placementFor({ position: "seated", view: "side" }, "full").mount, "table", "seated full body: lower than a table");
});

/* ---------------- FIX-06 / summary ---------------- */
import { bodyBox, FitChooser, fits, mapPoint, visibleRegion } from "./fit.ts";
import { summarise, summaryLines } from "./exercise-summary.ts";

test("FIX-06: full screen only while the required body region fits; overlay mapping follows the same fit", () => {
  // 360x640 portrait camera on a 390x844 phone viewport: cover crops the sides by ~7%.
  const region = visibleRegion(360, 640, 390, 844, "cover");
  assert.ok(region.x0 > 0.05 && region.x0 < 0.1 && region.y0 === 0, JSON.stringify(region));
  assert.ok(fits({ x0: 0.3, y0: 0.1, x1: 0.7, y1: 0.9 }, region));
  assert.ok(!fits({ x0: 0.05, y0: 0.1, x1: 0.7, y1: 0.9 }, region), "an arm near the picture edge would be cut off");
  // Landscape camera (640x360) on a portrait phone: cover would crop most of the width: only a centred narrow body fits.
  assert.ok(!fits({ x0: 0.3, y0: 0.05, x1: 0.7, y1: 0.95 }, visibleRegion(640, 360, 390, 844, "cover")));
  const c = new FitChooser(2000);
  assert.equal(c.update({ x0: 0.3, y0: 0.1, x1: 0.7, y1: 0.9 }, { w: 360, h: 640 }, { w: 390, h: 844 }, 0), "contain");
  assert.equal(c.update({ x0: 0.3, y0: 0.1, x1: 0.7, y1: 0.9 }, { w: 360, h: 640 }, { w: 390, h: 844 }, 2100), "cover");
  assert.equal(c.update({ x0: 0.02, y0: 0.1, x1: 0.7, y1: 0.9 }, { w: 360, h: 640 }, { w: 390, h: 844 }, 2200), "contain", "back at once");
  // Mapping: picture centre is the view centre in both fits; mirrored x flips around it.
  const m = mapPoint({ x: 0.5, y: 0.5 }, 360, 640, 390, 844, "cover", true);
  assert.ok(Math.abs(m.x - 195) < 0.01 && Math.abs(m.y - 422) < 0.01);
  const edge = mapPoint({ x: region.x0, y: 0 }, 360, 640, 390, 844, "cover", false);
  assert.ok(Math.abs(edge.x) < 0.01, "the visible region's edge maps to the screen edge");
  assert.equal(bodyBox([{ x: 0.2, y: 0.2, visibility: 0.9 }, { x: 0.8, y: 0.9, visibility: 0.1 }], [0, 1]), null, "half the points unseen: no box");
});

test("Summary: completed reps include form deviations (by rep number), partial and uncertain separate, camera problems not blamed on the patient", () => {
  const s = summarise({
    kind: "reps", target: 10, uncertain: 2, holds: [], trackingLosses: 1, lostSeconds: 4.2, visibleRatio: 0.93,
    faultText: (id) => ({ "knee-valgus": "knees falling inward" })[id] ?? id,
    reps: [
      { full: true, faults: [], side: null, observations: { support: "not-seen", source: "direct" } },
      { full: true, faults: ["knee-valgus"], side: null, observations: { support: "possible", source: "proxy" } },
      { full: false, faults: [], side: null },
      { full: true, faults: [], side: null, observations: { support: "unknown", source: "direct" } },
    ],
  });
  assert.equal(s.completed, 3);
  assert.equal(s.acceptable, 2);
  assert.deepEqual(s.deviations, [{ rep: 2, what: ["knees falling inward"] }]);
  assert.equal(s.partial, 1);
  assert.deepEqual(s.supportPossible, [2]);
  const en = summaryLines(s, "reps", "en").join(" | ");
  assert.match(en, /3 of 10 reps completed/);
  assert.match(en, /Rep 2: knees falling inward/);
  assert.match(en, /could not confirm \(not counted, not your fault\)/);
  assert.match(en, /Possible support use .* rep 2/);
  assert.doesNotMatch(en, /%|accuracy|score/i, "no invented clinical percentage");
  assert.ok(summaryLines(s, "reps", "hi").length === summaryLines(s, "reps", "en").length, "Hindi has every line");
});

test("Summary: reps without a fault are reported as 'no form problems seen', never as 'good form' (checks may not have been possible)", () => {
  const s = summarise({
    kind: "reps", target: 5, uncertain: 0, holds: [], trackingLosses: 0, lostSeconds: 0, visibleRatio: 1,
    faultText: (id) => id,
    reps: Array.from({ length: 5 }, () => ({ full: true, faults: [], side: null })),
  });
  const en = summaryLines(s, "reps", "en").join(" | ");
  assert.match(en, /5 with no form problems seen/);
  assert.doesNotMatch(en, /good form/i);
  assert.doesNotMatch(summaryLines(s, "reps", "hi").join(" | "), /सही तरीके से/);
});

test("head-and-shoulders framing (test accounts, neck): phone close at table height, head and shoulders in view", () => {
  const p = placementFor({ position: "seated", view: "front" }, "head");
  assert.equal(p.mount, "table");
  assert.equal(p.regions, "head-and-shoulders");
  assert.ok(p.distanceM[1] <= 1.2);
  assert.equal(placementLines(p, "en").regions, "Head and shoulders in view");
  assert.equal(placementLines(p, "hi").regions, "सिर और कंधे दिखें");
});
