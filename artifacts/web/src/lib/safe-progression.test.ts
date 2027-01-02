/**
 * Safety fix H17 (owner-approved 30 Dec 2026): Kynex never tells a patient to go further, deeper or higher than they did.
 * A movement short of the counting range is "not counted" and may be tried again only as far as is comfortable; the
 * prescribed range is the physiotherapist's. These tests guard the words patients see and hear, in English and Hindi,
 * and scan the patient code so the instruction cannot come back. `lib/motion/` is the frozen offline baseline (never
 * used by patients) and is deliberately not changed or scanned.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { HOLD_CUE, PARTIAL_CUE, VoiceCoach, explainExercise, getExercise, type RepRecord } from "@kynex/motion-experimental";
import { partialTip } from "./rep-feedback.ts";
import { clipsFor } from "./voice.ts";

const manifest = JSON.parse(readFileSync(new URL("../../public/voice/manifest.json", import.meta.url), "utf8")) as Record<"en" | "hi", Record<string, string>>;

/** Wording that pushes past the patient's current range. */
const UNSAFE = [
  /\bgo (a little |a bit |slightly )?further\b/i,
  /\bfurther (next time|each time)\b/i,
  /\bgo (a little |a bit )?(deeper|lower|higher)\b/i,
  /\bas far as you can\b/i,
  /\bpush (yourself|through the pain)\b/i,
  /थोड़ा और आगे/,
  /और आगे तक/,
  /आगे जाने को/,
  /पहले वाले जितना/,
];
const COMFORT_EN = /comfortable/i;
const COMFORT_HI = /आराम से/;
const unsafe = (s: string) => UNSAFE.find((r) => r.test(s));

function partialLine() {
  const c = new VoiceCoach();
  c.hear([{ type: "partial", rep: { faults: [] as string[] } as RepRecord, cue: PARTIAL_CUE }], 0, () => 0);
  return c.take(0, false)!.text;
}

test("H17: the engine's short-of-range cue is neutral and comfort-bounded in English and Hindi", () => {
  for (const s of [PARTIAL_CUE.en, PARTIAL_CUE.hi]) assert.equal(unsafe(s), undefined, s);
  assert.match(PARTIAL_CUE.en, COMFORT_EN);
  assert.match(PARTIAL_CUE.hi, COMFORT_HI);
});

test("H17: the on-screen tip after a short movement says not counted, only as far as is comfortable", () => {
  for (const lang of ["en", "hi"] as const) assert.equal(unsafe(partialTip(false, lang)), undefined, partialTip(false, lang));
  assert.match(partialTip(false, "en"), COMFORT_EN);
  assert.match(partialTip(false, "hi"), COMFORT_HI);
});

test("H17: the spoken line after a short movement is comfort-bounded and has a Fola recording in both languages", () => {
  const line = partialLine();
  assert.equal(unsafe(line.en), undefined, line.en);
  assert.equal(unsafe(line.hi), undefined, line.hi);
  assert.match(line.en, COMFORT_EN);
  assert.match(line.hi, COMFORT_HI);
  assert.ok(clipsFor(line.en, manifest.en), `no Fola clip: ${line.en}`);
  assert.ok(clipsFor(line.hi, manifest.hi), `no Fola clip: ${line.hi}`);
});

test("H17: the hold reason is unchanged (a dose already prescribed, not a range push)", () => {
  const c = new VoiceCoach();
  c.hear([{ type: "partial", rep: { faults: [] as string[] } as RepRecord, cue: HOLD_CUE }], 0, () => 0);
  assert.equal(c.take(0, false)?.text.en, "Not complete. Hold the top a little longer, and do that one again.");
});

test("H17: the exercise explanation no longer says the app tells you to go further", () => {
  const def = getExercise("squat")!;
  for (const lang of ["en", "hi"] as const) {
    const text = JSON.stringify(explainExercise(def, lang));
    assert.equal(unsafe(text), undefined, `${lang}: ${unsafe(text)}`);
  }
});

test("H17: no patient-facing source in the app or the patient engine contains progression wording", () => {
  const root = fileURLToPath(new URL("../../../../", import.meta.url));
  const dirs = ["artifacts/web/src", "lib/motion-experimental/src"];
  const found: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n)) {
        readFileSync(p, "utf8").split("\n").forEach((l, i) => {
          if (/^\s*(\/\/|\*|\/\*)/.test(l)) return; // comments describe code, they are not said or shown
          const r = unsafe(l);
          if (r) found.push(`${p.slice(root.length)}:${i + 1} ${r}`);
        });
      }
    }
  };
  for (const d of dirs) walk(join(root, d));
  assert.deepEqual(found, []);
});

test("H17: Fola clips that push further exist but no code plays them (recorded, unused)", () => {
  const root = fileURLToPath(new URL("../../../../", import.meta.url));
  const ids = ["reps.not_complete_further", "gentle.nearly_there", "range.as_first", "tip.11"];
  const keys = (lang: "en" | "hi") => Object.entries(manifest[lang]).filter(([, id]) => ids.includes(id)).map(([k]) => k);
  const src: string[] = [];
  const walk = (d: string) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n)) src.push(readFileSync(p, "utf8"));
    }
  };
  walk(join(root, "artifacts/web/src"));
  walk(join(root, "lib/motion-experimental/src"));
  const all = src.join("\n");
  for (const id of ids) assert.ok(!all.includes(id), `clip id used in code: ${id}`);
  // No source line normalises to one of those clips' words either (that is how the voice finds a clip).
  const norm = (s: string) => s.toLowerCase().replace(/[.,!?।:;'"’‘“”()-]/g, " ").replace(/\s+/g, " ").trim();
  const normAll = norm(all);
  for (const lang of ["en", "hi"] as const) for (const k of keys(lang)) assert.ok(!normAll.includes(k), `${lang}: ${k}`);
});
