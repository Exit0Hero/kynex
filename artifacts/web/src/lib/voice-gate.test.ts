/**
 * Camera sprint D, deterministic speech-queue tests (SIMULATED). The app's per-frame loop is reproduced: tracker events go
 * to the coach, the coach's take() runs on every frame, and what it returns goes through the in-set gate to a fake voice
 * that is busy for a fixed time per line. Checks: every count spoken, in order, never over another line, never late
 * (stale counts dropped), the gap still holds tips, and Original's behaviour is unchanged.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { VoiceCoach as ExperimentalCoach } from "@kynex/motion-experimental";
import { VoiceCoach as OriginalCoach } from "@kynex/motion";
import { inSetGate, inSetPriority, VOICE_GAP_MS } from "./voice-gate.ts";

type Said = { t: number; end: number; text: string; kind: string };
const FRAME = 33;
const COUNT_MAX_WAIT_MS = 2500;
/** Seconds of speech per line: about 0.6 s for a number, 0.25 s per further word. */
const dur = (text: string) => 600 + 250 * Math.max(0, text.split(/\s+/).length - 1);

function simulate(opts: { experimental: boolean; repTimes: number[]; tips?: { t: number; text: string }[]; endMs: number; lang?: "en" | "hi" }) {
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
    while (tips.length && tips[0]!.t <= now) coach.offer("tip", { en: tips.shift()!.text, hi: "सुझाव" }, now);
    const speaking = now < busyUntil;
    const cue = coach.take(now, speaking);
    if (!cue) continue;
    const text = opts.lang === "hi" ? cue.text.hi : cue.text.en;
    const why = inSetGate({ voiceOn: true, speaking, now, lastSpokenAt, priority: inSetPriority(cue as { kind: string; framing?: boolean }, opts.experimental) });
    if (why) { dropped.push({ t: now, text, why }); continue; }
    lastSpokenAt = now;
    busyUntil = now + dur(text);
    said.push({ t: now, end: busyUntil, text, kind: cue.kind });
  }
  return { said, dropped };
}

const evenly = (n: number, first: number, every: number) => Array.from({ length: n }, (_, i) => first + i * every);
const noOverlap = (said: Said[]) => said.every((s, i) => i === 0 || s.t >= said[i - 1]!.end);

for (const every of [1500, 2000, 2500, 3000, 4000]) {
  for (const lang of ["en", "hi"] as const) {
    test(`D: experimental, 8 reps ${every} ms apart (${lang}): every count spoken once, in order, on time, never overlapping`, () => {
      const repTimes = evenly(8, 3000, every);
      const { said } = simulate({ experimental: true, repTimes, endMs: repTimes.at(-1)! + 4000, lang });
      const counts = said.filter((s) => s.kind === "count");
      assert.deepEqual(counts.map((s) => s.text), ["1", "2", "3", "4", "5", "6", "7", "8"]);
      counts.forEach((s, i) => assert.ok(s.t - repTimes[i]! <= COUNT_MAX_WAIT_MS, `count ${i + 1} late: ${s.t - repTimes[i]!} ms`));
      assert.ok(noOverlap(said));
    });
  }
}

test("D: experimental, a tip playing when a rep ends: the count waits for it and is spoken, or dropped if over 2.5 s late; never over it", () => {
  // A long tip (about 4.1 s) starts at 2.9 s; reps at 3.0 s and 6.0 s.
  const long = "Keep your chest up and push your knees out over your toes as you go down slowly";
  const { said, dropped } = simulate({ experimental: true, repTimes: [3000, 6000], tips: [{ t: 2900, text: long }], endMs: 10000 });
  assert.ok(noOverlap(said));
  const counts = said.filter((s) => s.kind === "count");
  // "1" would be over 2.5 s late after the tip: dropped by the coach (no stale count); "2" spoken.
  assert.deepEqual(counts.map((s) => s.text), ["2"]);
  assert.ok(counts.every((s) => s.t - (s.text === "2" ? 6000 : 3000) <= COUNT_MAX_WAIT_MS));
  assert.equal(dropped.filter((d) => /^\d+$/.test(d.text)).length, 0, "no count dropped by the gate");
});

test("D: experimental, tips keep the 6 s gap after a count", () => {
  const { said, dropped } = simulate({ experimental: true, repTimes: [3000], tips: [{ t: 4000, text: "Slow down a little" }], endMs: 9000 });
  assert.deepEqual(said.map((s) => s.text), ["1"]);
  assert.ok(dropped.some((d) => d.text === "Slow down a little" && d.why === "voice gap"));
  assert.ok(VOICE_GAP_MS === 6000);
});

// D3 replaced (owner-approved requirement change, 11 Dec 2026, FIX-07): the Original engine used to keep the 6 s gap for
// counts, so reps 2.5 s apart were spoken as "1, 4, 7". Every confirmed rep is now eligible for one number on both engines.
for (const every of [1500, 2000, 2500, 3000, 4000]) {
  for (const lang of ["en", "hi"] as const) {
    test(`FIX-07: Original, 8 reps ${every} ms apart (${lang}): every count spoken once, in order, on time, never overlapping`, () => {
      const repTimes = evenly(8, 3000, every);
      const { said, dropped } = simulate({ experimental: false, repTimes, endMs: repTimes.at(-1)! + 4000, lang });
      const counts = said.filter((s) => s.kind === "count");
      assert.deepEqual(counts.map((s) => s.text), ["1", "2", "3", "4", "5", "6", "7", "8"]);
      counts.forEach((s, i) => assert.ok(s.t - repTimes[i]! <= COUNT_MAX_WAIT_MS, `count ${i + 1} late: ${s.t - repTimes[i]!} ms`));
      assert.ok(noOverlap(said));
      assert.equal(dropped.filter((d) => d.why === "voice gap").length, 0);
    });
  }
}

test("FIX-07: Original, tips keep the 6 s gap after a count; counts never spoken over a tip", () => {
  const { said, dropped } = simulate({ experimental: false, repTimes: [3000, 9500], tips: [{ t: 4000, text: "Slow down a little" }], endMs: 13000 });
  assert.deepEqual(said.filter((s) => s.kind === "count").map((s) => s.text), ["1", "2"]);
  assert.ok(dropped.some((d) => d.text === "Slow down a little" && d.why === "voice gap"));
  assert.ok(noOverlap(said));
});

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
