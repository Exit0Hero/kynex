/**
 * Deterministic speech tests for a set (SIMULATED). The app's per-frame loop is reproduced: tracker events go to the
 * coach; a counted rep's number is taken with takeCount() and said AT ONCE, cutting short whatever is playing (the
 * app's speakCount); every other line comes from take() through the in-set gate to a fake voice that is busy for a
 * fixed time per line.
 *
 * History: camera sprint D (8 Dec 2026) tested numbers going through the gate, where the 6 s gap lost every other
 * number on the original engine. Since the spoken count (5 Dec 2026 in the main app, brought into the experimental
 * coach on 10 Dec 2026) numbers no longer pass the gate on either engine, so these tests check that instead.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { VoiceCoach as ExperimentalCoach } from "@kynex/motion-experimental";
import { VoiceCoach as OriginalCoach } from "@kynex/motion";
import { inSetGate, inSetPriority, VOICE_GAP_MS } from "./voice-gate.ts";

type Said = { t: number; end: number; text: string; kind: string };
const FRAME = 33;
/** Seconds of speech per line: about 0.6 s for a number, 0.25 s per further word. */
const dur = (text: string) => 600 + 250 * Math.max(0, text.split(/\s+/).length - 1);

function simulate(opts: { experimental: boolean; repTimes: number[]; tips?: { t: number; text: string }[]; endMs: number }) {
  const coach = opts.experimental ? new ExperimentalCoach() : new OriginalCoach();
  const said: Said[] = [];
  const dropped: { t: number; text: string; why: string }[] = [];
  let busyUntil = -Infinity;
  let lastSpokenAt = -Infinity;
  let reps = 0;
  const repTimes = [...opts.repTimes];
  const tips = [...(opts.tips ?? [])];
  for (let now = 0; now <= opts.endMs; now += FRAME) {
    while (repTimes.length && repTimes[0]! <= now) {
      repTimes.shift();
      reps++;
      const rep = { full: true, faults: [] as string[] } as never;
      coach.hear([{ type: "rep", rep }] as never, now, () => reps);
    }
    // The number is said at once: whatever is playing is cut short (speakCount).
    const n = coach.takeCount();
    if (n !== null) {
      const playing = said.at(-1);
      if (playing && playing.end > now) playing.end = now;
      busyUntil = now + dur(String(n));
      said.push({ t: now, end: busyUntil, text: String(n), kind: "count" });
    }
    while (tips.length && tips[0]!.t <= now) coach.offer("tip", { en: tips.shift()!.text, hi: "सुझाव" }, now);
    const speaking = now < busyUntil;
    const cue = coach.take(now, speaking);
    if (!cue) continue;
    const why = inSetGate({ voiceOn: true, speaking, now, lastSpokenAt, priority: inSetPriority(cue as { kind: string; framing?: boolean }, opts.experimental) });
    if (why) { dropped.push({ t: now, text: cue.text.en, why }); continue; }
    lastSpokenAt = now;
    busyUntil = now + dur(cue.text.en);
    said.push({ t: now, end: busyUntil, text: cue.text.en, kind: cue.kind });
  }
  return { said, dropped };
}

const evenly = (n: number, first: number, every: number) => Array.from({ length: n }, (_, i) => first + i * every);
const noOverlap = (said: Said[]) => said.every((s, i) => i === 0 || s.t >= said[i - 1]!.end);

for (const experimental of [true, false]) {
  const name = experimental ? "experimental" : "original";
  for (const every of [1500, 2000, 2500, 3000, 4000]) {
    test(`count, ${name} engine, 8 reps ${every} ms apart: every number said once, in order, at once, never overlapping`, () => {
      const repTimes = evenly(8, 3000, every);
      const { said } = simulate({ experimental, repTimes, endMs: repTimes.at(-1)! + 4000 });
      const counts = said.filter((s) => s.kind === "count");
      assert.deepEqual(counts.map((s) => s.text), ["1", "2", "3", "4", "5", "6", "7", "8"]);
      counts.forEach((s, i) => assert.ok(s.t - repTimes[i]! <= FRAME, `count ${i + 1} late: ${s.t - repTimes[i]!} ms`));
      assert.ok(noOverlap(said));
    });
  }

  test(`count, ${name} engine: a tip playing when a rep ends is cut short by the number, not spoken over`, () => {
    // A long tip (about 4.1 s) starts at 2.9 s; reps at 3.0 s and 6.0 s.
    const long = "Keep your chest up and push your knees out over your toes as you go down slowly";
    const { said } = simulate({ experimental, repTimes: [3000, 6000], tips: [{ t: 2900, text: long }], endMs: 10000 });
    assert.deepEqual(said.map((s) => s.kind), ["tip", "count", "count"]);
    assert.equal(said[0]!.end, said[1]!.t, "the tip stops when the number starts");
    assert.deepEqual(said.filter((s) => s.kind === "count").map((s) => s.text), ["1", "2"]);
    assert.ok(noOverlap(said));
  });

  test(`count, ${name} engine: a tip offered while a number plays waits for it to finish`, () => {
    const { said } = simulate({ experimental, repTimes: [3000], tips: [{ t: 3100, text: "Slow down a little" }], endMs: 9000 });
    assert.deepEqual(said.map((s) => s.text), ["1", "Slow down a little"]);
    assert.ok(said[1]!.t >= said[0]!.end);
  });
}

test("gate: voice off and speaking win over priority; priority skips only the gap", () => {
  const base = { voiceOn: true, speaking: false, now: 1000, lastSpokenAt: 0, priority: false };
  assert.equal(inSetGate({ ...base, voiceOn: false, priority: true }), "voice off");
  assert.equal(inSetGate({ ...base, speaking: true, priority: true }), "speaking");
  assert.equal(inSetGate(base), "voice gap");
  assert.equal(inSetGate({ ...base, priority: true }), null);
  assert.equal(inSetGate({ ...base, now: VOICE_GAP_MS }), null);
  assert.equal(inSetPriority({ kind: "count" }, false), true); // FIX-07 (approved 11 Dec 2026): was false
  assert.equal(inSetPriority({ kind: "count" }, true), true);
  assert.equal(inSetPriority({ kind: "tip" }, true), false);
  assert.equal(inSetPriority({ kind: "setup", framing: true }, false), true);
});
