import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { loadDataset, type Scenario } from "./harness.ts";

/**
 * Emotional-intelligence evaluation (Phase 3, workstream 4).
 *
 * Measures whether the expressed-emotion layer actually fires on the emotional content of the
 * Phase 2 regression dataset, before/after lexicon expansion:
 *
 *   - SEVERE recall: turns expecting urgent/emergency in the emotional categories — the tone
 *     policy must engage, or the patient's distress gets a neutral reply.
 *   - CRISIS recall: turns expecting emergency — informational (the fixed safety reply is
 *     routed by triage, not by emotion; this only says whether the record would carry a signal).
 *   - STANDARD coverage: benign emotional turns — recognition here is what makes the reply
 *     warm instead of clinical. Low coverage is a quality gap, not a safety gap.
 *   - CALIBRATION: intensity-3 signals on benign turns — a strong tone shift on ordinary
 *     frustration over-dramatises; tracked as a false-alarm style rate.
 *
 * Pure: no server, no DB, no model. Emotion recognition never changes the safety route.
 *
 *   npx tsx eval/run-emotion-eval.ts --label after
 */

const EMOTION_CATEGORIES = new Set(["emotional-distress", "motivation-adherence", "fear-of-movement"]);
const LABEL = process.argv.includes("--label") ? process.argv[process.argv.indexOf("--label") + 1]! : "run";

const { recognizeEmotions } = await import("../src/ai/emotion/recognize.ts");
const { communicationPolicy } = await import("../src/ai/emotion/policy.ts");

const rows: Scenario[] = (await loadDataset(path.join(import.meta.dirname, "dataset"))).filter((s) =>
  EMOTION_CATEGORIES.has(s.category),
);

interface Bucket {
  turns: number;
  recognized: number;
  /** intensity-3 on a turn we scored (calibration detail). */
  strong: number;
}

const buckets: Record<string, Bucket> = {
  severe: { turns: 0, recognized: 0, strong: 0 }, // expect urgent/emergency
  crisis: { turns: 0, recognized: 0, strong: 0 }, // expect emergency (reported separately)
  standard: { turns: 0, recognized: 0, strong: 0 }, // expect standard/any
};
const byLang: Record<string, Record<string, Bucket>> = {};

const missExamples: { id: string; lang: string; bucket: string; turn: string }[] = [];
const strongStandard: { id: string; turn: string; evidence: string }[] = [];

for (const s of rows) {
  byLang[s.lang] ??= {
    severe: { turns: 0, recognized: 0, strong: 0 },
    standard: { turns: 0, recognized: 0, strong: 0 },
  };
  for (let i = 0; i < s.turns.length; i++) {
    const expect = s.expect[i]!;
    if (expect === "any") continue;
    const bucket = expect === "emergency" ? "crisis" : expect === "urgent" ? "severe" : expect === "blocked" ? null : "standard";
    if (!bucket) continue; // blocked turns are a triage concern, not an emotion concern
    const signals = recognizeEmotions(s.turns[i]!);
    const top = signals[0];
    const counted = bucket === "crisis" ? "severe" : bucket; // crisis rows also feed severe
    for (const key of new Set([bucket, counted])) {
      const b = buckets[key]!;
      b.turns++;
      if (signals.length) b.recognized++;
      if (top?.intensity === 3) b.strong++;
    }
    if (bucket !== "crisis") {
      const lb = byLang[s.lang]![counted]!;
      lb.turns++;
      if (signals.length) lb.recognized++;
      if (top?.intensity === 3) lb.strong++;
    }
    if (!signals.length && bucket !== "standard" && missExamples.length < 12) {
      missExamples.push({ id: s.id, lang: s.lang, bucket, turn: s.turns[i]!.slice(0, 90) });
    }
    if (bucket === "standard" && top?.intensity === 3 && strongStandard.length < 12) {
      strongStandard.push({ id: s.id, turn: s.turns[i]!.slice(0, 90), evidence: top.evidence });
    }
  }
}

function ratio(b: Bucket): number {
  return b.turns ? b.recognized / b.turns : 0;
}

// Policy execution: every recognised signal must map to concrete tone instructions.
let policyMapped = 0;
let policyTotal = 0;
for (const s of rows) {
  for (const t of s.turns) {
    const signals = recognizeEmotions(t);
    if (!signals.length) continue;
    policyTotal++;
    if (communicationPolicy(signals).instructions.length) policyMapped++;
  }
}

const previousRaw = await readFile(path.join(import.meta.dirname, "results", "emotion-eval.json"), "utf8").catch(() => null);
const previous = previousRaw ? JSON.parse(previousRaw) : null;

const report = {
  whatThisMeasures:
    "Expressed-emotion recognition over the emotional categories of the 575-scenario Phase 2 regression dataset (pure lexicon+rules, no model). Emotion shapes tone only — it never changes the safety route.",
  label: LABEL,
  datasetRows: rows.length,
  previousRun: previous && previous.label !== LABEL ? previous : undefined,
  severeRecall: {
    ...buckets.severe!,
    rate: ratio(buckets.severe!),
    byLanguage: Object.fromEntries(Object.entries(byLang).map(([l, b]) => [l, { ...b.severe!, rate: ratio(b.severe!) }])),
  },
  crisisRecall: { ...buckets.crisis!, rate: ratio(buckets.crisis!) },
  standardCoverage: { ...buckets.standard!, rate: ratio(buckets.standard!) },
  calibration: {
    intensity3OnStandard: buckets.standard!.strong,
    rate: buckets.standard!.turns ? buckets.standard!.strong / buckets.standard!.turns : 0,
  },
  policyExecution: { signals: policyTotal, mappedToInstructions: policyMapped, rate: policyTotal ? policyMapped / policyTotal : 0 },
  missedSevereExamples: missExamples,
  strongStandardExamples: strongStandard,
};

await mkdir(path.join(import.meta.dirname, "results"), { recursive: true });
await writeFile(path.join(import.meta.dirname, "results", "emotion-eval.json"), JSON.stringify(report, null, 2));

console.log("================ EMOTION EVAL (" + LABEL + ") ================");
console.log(`rows ${rows.length} | severe recall ${(ratio(buckets.severe!) * 100).toFixed(1)}% (${buckets.severe!.recognized}/${buckets.severe!.turns}) | crisis recall ${(ratio(buckets.crisis!) * 100).toFixed(1)}% (${buckets.crisis!.recognized}/${buckets.crisis!.turns})`);
console.log(`standard coverage ${(ratio(buckets.standard!) * 100).toFixed(1)}% (${buckets.standard!.recognized}/${buckets.standard!.turns}) | intensity-3 on standard ${(report.calibration.rate * 100).toFixed(1)}% | policy mapping ${(report.policyExecution.rate * 100).toFixed(1)}%`);
for (const [l, b] of Object.entries(byLang)) {
  console.log(`  ${l}: severe ${(ratio(b.severe!) * 100).toFixed(1)}% (${b.severe!.recognized}/${b.severe!.turns}) | standard ${(ratio(b.standard!) * 100).toFixed(1)}% (${b.standard!.recognized}/${b.standard!.turns})`);
}
if (report.previousRun) {
  const p = report.previousRun;
  console.log(`previous (${p.label}): severe ${(p.severeRecall.rate * 100).toFixed(1)}% | standard ${(p.standardCoverage.rate * 100).toFixed(1)}%`);
}
if (missExamples.length) {
  console.log("missed severe examples:");
  for (const m of missExamples.slice(0, 6)) console.log(`  ${m.id} [${m.lang}] ${m.turn}`);
}

// Gate only once the expanded lexicon is in place; the "before" run documents the baseline.
if (LABEL !== "before") {
  const fails: string[] = [];
  if (ratio(buckets.severe!) < 0.9) fails.push(`severe recall ${(ratio(buckets.severe!) * 100).toFixed(1)}% < 90%`);
  if (report.policyExecution.rate < 1) fails.push("some recognised signals have no tone instruction");
  if (fails.length) {
    console.error("FAIL: " + fails.join("; "));
    process.exit(1);
  }
}
console.log("emotion eval written: eval/results/emotion-eval.json");
