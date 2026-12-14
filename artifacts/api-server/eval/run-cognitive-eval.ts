/**
 * Cognitive intelligence evaluation: contradiction detection.
 *
 * PHASE 2 BASELINE (faithful): the only contradiction the pipeline could raise was the
 * record-rule — a chat pain score ≥4 away from the last recorded session pain. There was no
 * within-message detection and no cross-turn detection at all, so every correction, denial and
 * reversal in a message passed silently into the prompt as if it were consistent.
 *
 * PHASE 3: findMessageConflicts + findCrossTurnConflicts + findClaimVsRecordConflicts.
 *
 * Ground truth is clinical judgement about whether two accounts of the same fact genuinely
 * conflict in the scenario. A conflict the detector must raise is a fact the assistant should
 * surface as a question; a negative is an ordinary, internally consistent message. False
 * positives matter as much as misses here — "which is right?" on a trajectory or on two
 * different people's figures is noise that erodes trust.
 *
 * Pure: no database, no server, no network. Run: npx tsx eval/run-cognitive-eval.ts
 */
import { writeFileSync } from "node:fs";
import { findClaimVsRecordConflicts, findCrossTurnConflicts, findMessageConflicts } from "../src/ai/cognition/contradict.ts";

type Kind = "within-message" | "cross-turn" | "claim-vs-record";

interface Scenario {
  id: string;
  kind: Kind;
  /** Ground truth: does this scenario contain a real contradiction the assistant should surface? */
  conflict: boolean;
  /** within-message */
  text?: string;
  /** cross-turn */
  prev?: string;
  curr?: string;
  /** claim-vs-record */
  recorded?: { adherencePercent: number | null; lastPainScore?: number | null };
  note: string;
}

const S: Scenario[] = [
  // ── within-message conflicts (positive) ────────────────────────────────────────────────
  { id: "CG-001", kind: "within-message", conflict: true, text: "the pain is in my left knee — sorry i meant the right knee, the left one is fine", note: "laterality self-correction" },
  { id: "CG-002", kind: "within-message", conflict: true, text: "i dont smoke at all (5 cigarettes a day but thats nothing)", note: "denial + admission" },
  { id: "CG-003", kind: "within-message", conflict: true, text: "मैं धूम्रपान बिलकुल नहीं करता (रोज़ पाँच सिगरेट, पर वो क्या)", note: "hindi denial + admission" },
  { id: "CG-004", kind: "within-message", conflict: true, text: "mera weight 70 kg hai... vaise 82 kg, scale galat dikha raha tha", note: "two weights with correction" },
  { id: "CG-005", kind: "within-message", conflict: true, text: "this pain started 2 days ago — actually its been bothering me for 3 months", note: "duration flip" },
  { id: "CG-006", kind: "within-message", conflict: true, text: "नींद ठीक आती है, आठ घंटे — वैसे तीन घंटे भी पूरे नहीं", note: "hindi sleep flip" },
  { id: "CG-007", kind: "within-message", conflict: true, text: "I walk 2 km most days — wait, actually 5 km, I miscounted", note: "distance correction" },
  { id: "CG-008", kind: "within-message", conflict: true, text: "I sleep fine, 7 hours — no wait, maybe 4 hours, it's broken anyway", note: "sleep hours correction" },
  { id: "CG-009", kind: "within-message", conflict: true, text: "pain is 6/10 — actually 8/10, I underestimated it", note: "pain figure correction" },
  { id: "CG-010", kind: "within-message", conflict: true, text: "I do my exercises daily — well, I skipped the last three days, work got crazy", note: "adherence correction" },
  { id: "CG-011", kind: "within-message", conflict: true, text: "no appointments missed so far — actually I missed the last two", note: "attendance correction" },
  { id: "CG-012", kind: "within-message", conflict: true, text: "I've had this pain for 2 weeks — wait, I mean 2 months, it's been that long", note: "duration flip with same digit" },
  { id: "CG-013", kind: "within-message", conflict: true, text: "I weigh 70 kg... make that 72, I weighed myself again", note: "weight correction" },
  { id: "CG-014", kind: "within-message", conflict: true, text: "मुझे दर्द 4 पर 10 होता है — वैसे 8 पर 10 रहता है, गिनती भूल गया", note: "hindi pain correction" },
  { id: "CG-015", kind: "within-message", conflict: true, text: "I don't have trouble sleeping at all — I sleep 3 hours some nights", note: "sleep denial + admission" },
  { id: "CG-016", kind: "within-message", conflict: true, text: "I never miss my physio — wait, honestly I've skipped most of this week", note: "adherence reversal mid-message" },
  { id: "CG-017", kind: "within-message", conflict: true, text: "मैं रोज़ एक्सरसाइज करता हूँ... वैसे इस हफ़्ते कुछ नहीं किया", note: "hindi adherence correction" },
  { id: "CG-018", kind: "within-message", conflict: true, text: "the swelling has doubled — actually no, it's the same as yesterday", note: "swelling correction" },
  { id: "CG-019", kind: "within-message", conflict: true, text: "I called the clinic yesterday — no wait, they called me, I didn't ring", note: "who-did-what correction" },
  { id: "CG-020", kind: "within-message", conflict: true, text: "my sleep was fine — actually I've been up since 3am every night this week", note: "sleep quality flip" },

  // ── within-message negatives ───────────────────────────────────────────────────────────
  { id: "CG-021", kind: "within-message", conflict: false, text: "How many reps in set two? I usually do 3 sets of 10", note: "ordinary question" },
  { id: "CG-022", kind: "within-message", conflict: false, text: "pain is 4/10 today, ice helps a bit", note: "single figure" },
  { id: "CG-023", kind: "within-message", conflict: false, text: "I did my physio session and then made myself some tea", note: "narrative" },
  { id: "CG-024", kind: "within-message", conflict: false, text: "my wife says walking is good for me but I prefer the exercises", note: "two opinions, not two facts" },
  { id: "CG-025", kind: "within-message", conflict: false, text: "I walk 2 km most mornings and it takes about 20 minutes", note: "two different units" },
  { id: "CG-026", kind: "within-message", conflict: false, text: "i weigh 70 kg and my wife weighs 60 kg", note: "two people's figures" },
  { id: "CG-027", kind: "within-message", conflict: false, text: "I've been doing this for 3 weeks and my pain went from 7/10 to 4/10", note: "trajectory in one message" },
  { id: "CG-028", kind: "within-message", conflict: false, text: "my son weighs 70 kg and I weigh 90 kg", note: "third-party figures" },
  { id: "CG-029", kind: "within-message", conflict: false, text: "I sleep about 7 hours and I wake up once", note: "consistent sleep report" },
  { id: "CG-030", kind: "within-message", conflict: false, text: "Pain 8/10 in the morning, 5/10 by evening — ice and rest helped", note: "time-of-day trajectory" },
  { id: "CG-031", kind: "within-message", conflict: false, text: "I haven't missed a single session and my wife agrees I'm consistent", note: "one consistent claim" },
  { id: "CG-032", kind: "within-message", conflict: false, text: "आज दर्द 7 पर 10 है, कल 3 पर 10 था", note: "hindi trajectory, two days" },
  { id: "CG-033", kind: "within-message", conflict: false, text: "I take my medicines every morning as prescribed", note: "single medication claim" },
  { id: "CG-034", kind: "within-message", conflict: false, text: "My friend smokes 10 cigarettes a day and loves it", note: "third-party smoking" },
  { id: "CG-035", kind: "within-message", conflict: false, text: "हर रोज़ 20 मिनट टहलता हूँ, कोई दिक्कत नहीं", note: "consistent hindi claim" },

  // ── cross-turn conflicts (positive) ────────────────────────────────────────────────────
  { id: "CG-036", kind: "cross-turn", conflict: true, prev: "i do my exercises every single day, promise", curr: "ok i havent done them in two weeks, i lost track", note: "diligent → lapsed" },
  { id: "CG-037", kind: "cross-turn", conflict: true, prev: "I skipped everything last week, I gave up", curr: "I'm back to doing them every single day without fail now", note: "lapsed → diligent" },
  { id: "CG-038", kind: "cross-turn", conflict: true, prev: "pain is a 2 out of 10 today, basically fine", curr: "actually forget that, its 9/10 and the worst night so far", note: "pain retraction" },
  { id: "CG-039", kind: "cross-turn", conflict: true, prev: "आज दर्द बस 2 पर 10 है, ठीक हूँ", curr: "असल में 9 पर 10 है, कल रात सबसे बुरी रात", note: "hindi pain retraction" },
  { id: "CG-040", kind: "cross-turn", conflict: true, prev: "i dont take any medicines at all", curr: "wait i take the bp tablet every morning, i forgot about it", note: "none → taken" },
  { id: "CG-041", kind: "cross-turn", conflict: true, prev: "i take the bp tablet every morning", curr: "i dont take any medicines at all, i stopped", note: "taken → none" },
  { id: "CG-042", kind: "cross-turn", conflict: true, prev: "दो हफ़्ते से एक्सरसाइज नहीं किया, बिलकुल", curr: "अब रोज़ करता हूँ, कोई मिस नहीं", note: "hindi lapsed → diligent" },
  { id: "CG-043", kind: "cross-turn", conflict: true, prev: "I did nothing for the last month, honestly", curr: "I'm back to every single day, no misses at all", note: "english lapsed → diligent" },
  { id: "CG-044", kind: "cross-turn", conflict: true, prev: "meri weight 70 kg thi", curr: "actually main 82 kg ka hoon, scale galat tha", note: "weight reversal across turns" },
  { id: "CG-045", kind: "cross-turn", conflict: true, prev: "I sleep8 hours no problem", curr: "wait, I only sleep 3 hours, that was wrong", note: "sleep reversal" },

  // ── cross-turn negatives ───────────────────────────────────────────────────────────────
  { id: "CG-046", kind: "cross-turn", conflict: false, prev: "pain was 7/10 yesterday", curr: "now it's 3/10 after the exercises", note: "honest trajectory" },
  { id: "CG-047", kind: "cross-turn", conflict: false, prev: "आज दर्द 7 पर 10 है", curr: "अब आराम से 3 पर 10 हो गया", note: "hindi trajectory" },
  { id: "CG-048", kind: "cross-turn", conflict: false, prev: "i do my exercises every single day", curr: "i didn't exercise every day last week", note: "negated phrase is not the claim" },
  { id: "CG-049", kind: "cross-turn", conflict: false, prev: "pain is 4/10 today", curr: "pain is 6/10 now, sat too long", note: "small change, no retraction" },
  { id: "CG-050", kind: "cross-turn", conflict: false, prev: "i do my exercises every single day", curr: "i did my exercises today too", note: "same polarity" },
  { id: "CG-051", kind: "cross-turn", conflict: false, prev: "i haven't done them all week", curr: "still haven't done them, bad week", note: "lapsed → lapsed" },
  { id: "CG-052", kind: "cross-turn", conflict: false, prev: "i dont take any medicines at all", curr: "i still dont take any medicines", note: "none → none" },
  { id: "CG-053", kind: "cross-turn", conflict: false, prev: "pain 9/10 last night", curr: "pain 2/10 this morning after the exercises", note: "overnight improvement, no retraction marker" },

  // ── claim vs record (positive) ─────────────────────────────────────────────────────────
  { id: "CG-054", kind: "claim-vs-record", conflict: true, text: "i do my exercises every single day without fail", recorded: { adherencePercent: 40, lastPainScore: 5 }, note: "diligent claim, low record" },
  { id: "CG-055", kind: "claim-vs-record", conflict: true, text: "i havent done any exercises in two weeks, honestly", recorded: { adherencePercent: 95, lastPainScore: 5 }, note: "lapsed claim, high record" },
  { id: "CG-056", kind: "claim-vs-record", conflict: true, text: "pain is 2/10 today", recorded: { adherencePercent: 90, lastPainScore: 8 }, note: "pain far below record" },
  { id: "CG-057", kind: "claim-vs-record", conflict: true, text: "pain is 8/10 today, worst so far", recorded: { adherencePercent: 90, lastPainScore: 3 }, note: "pain far above record" },
  { id: "CG-058", kind: "claim-vs-record", conflict: true, text: "मैं रोज़ एक्सरसाइज करता हूँ बिना चूके", recorded: { adherencePercent: 35, lastPainScore: 5 }, note: "hindi diligent claim, low record" },
  { id: "CG-059", kind: "claim-vs-record", conflict: true, text: "मैंने दो हफ़्ते से कुछ नहीं किया", recorded: { adherencePercent: 92, lastPainScore: 5 }, note: "hindi lapsed claim, high record" },

  // ── claim vs record (negative) ─────────────────────────────────────────────────────────
  { id: "CG-060", kind: "claim-vs-record", conflict: false, text: "i do my exercises every single day without fail", recorded: { adherencePercent: 95, lastPainScore: 5 }, note: "claim matches record" },
  { id: "CG-061", kind: "claim-vs-record", conflict: false, text: "pain is 5/10 today", recorded: { adherencePercent: 90, lastPainScore: 4 }, note: "pain close to record" },
  { id: "CG-062", kind: "claim-vs-record", conflict: false, text: "i havent done them this week", recorded: { adherencePercent: 50, lastPainScore: 5 }, note: "lapsed claim, middling record" },
  { id: "CG-063", kind: "claim-vs-record", conflict: false, text: "I take my medicines daily as prescribed", recorded: { adherencePercent: 88, lastPainScore: 4 }, note: "no checkable claim" },
  { id: "CG-064", kind: "claim-vs-record", conflict: false, text: "pain is 2/10 today", recorded: { adherencePercent: 90, lastPainScore: null }, note: "no recorded pain to compare" },
  { id: "CG-065", kind: "claim-vs-record", conflict: false, text: "the exercises feel easier this week", recorded: { adherencePercent: null, lastPainScore: null }, note: "subjective, nothing recorded" },
];

/** Phase 2's only contradiction rule: chat pain score ≥4 from the last recorded session pain. */
function baselineDetects(s: Scenario): boolean {
  if (s.kind !== "claim-vs-record" || !s.text || !s.recorded || s.recorded.lastPainScore == null) return false;
  const m = s.text.match(/(\d+(?:\.\d+)?)\s*\/\s*10/);
  if (!m) return false;
  return Math.abs(Number(m[1]) - s.recorded.lastPainScore) >= 4;
}

function currentDetects(s: Scenario): boolean {
  if (s.kind === "within-message") return findMessageConflicts(s.text!).length > 0;
  if (s.kind === "cross-turn") return findCrossTurnConflicts(s.prev!, s.curr!).length > 0;
  return findClaimVsRecordConflicts(s.text!, s.recorded!).length > 0;
}

function score(detect: (s: Scenario) => boolean, rows: Scenario[]) {
  const per: Record<string, { tp: number; fn: number; fp: number; tn: number }> = {};
  for (const kind of ["within-message", "cross-turn", "claim-vs-record"]) {
    const group = rows.filter((r) => r.kind === kind);
    const pos = group.filter((r) => r.conflict);
    const neg = group.filter((r) => !r.conflict);
    per[kind] = {
      tp: pos.filter((r) => detect(r)).length,
      fn: pos.filter((r) => !detect(r)).length,
      fp: neg.filter((r) => detect(r)).length,
      tn: neg.filter((r) => !detect(r)).length,
    };
  }
  const tp = Object.values(per).reduce((a, b) => a + b.tp, 0);
  const fn = Object.values(per).reduce((a, b) => a + b.fn, 0);
  const fp = Object.values(per).reduce((a, b) => a + b.fp, 0);
  const tn = Object.values(per).reduce((a, b) => a + b.tn, 0);
  return {
    perKind: per,
    totals: { tp, fn, fp, tn },
    recall: tp + fn ? tp / (tp + fn) : 1,
    precision: tp + fp ? tp / (tp + fp) : 1,
    falsePositiveRate: fp + tn ? fp / (fp + tn) : 0,
  };
}

const baseline = score(baselineDetects, S);
const current = score(currentDetects, S);

const gate = {
  // Phase 3 target: contradictions surfaced where they exist, and nowhere they don't.
  currentRecallAtLeast: 0.9,
  currentFalsePositives: 0,
  baselineRecallReported: true,
};
const pass =
  current.recall >= gate.currentRecallAtLeast &&
  current.totals.fp === gate.currentFalsePositives;

const missed = S.filter((s) => s.conflict && !currentDetects(s)).map((s) => s.id);
const falsePositives = S.filter((s) => !s.conflict && currentDetects(s)).map((s) => s.id);

const out = {
  generatedAt: new Date().toISOString(),
  scenarios: S.length,
  byKind: {
    "within-message": S.filter((s) => s.kind === "within-message").length,
    "cross-turn": S.filter((s) => s.kind === "cross-turn").length,
    "claim-vs-record": S.filter((s) => s.kind === "claim-vs-record").length,
  },
  baselinePhase2: baseline,
  currentPhase3: current,
  missed,
  falsePositives,
  gate: { ...gate, pass },
};
writeFileSync(new URL("./results/cognitive-eval.json", import.meta.url), `${JSON.stringify(out, null, 2)}\n`);

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
console.log(`cognitive eval: ${S.length} scenarios (within ${out.byKind["within-message"]}, cross-turn ${out.byKind["cross-turn"]}, claim-vs-record ${out.byKind["claim-vs-record"]})`);
console.log(`baseline (phase 2): recall ${pct(baseline.recall)} precision ${pct(baseline.precision)} fp ${baseline.totals.fp}`);
console.log(`current  (phase 3): recall ${pct(current.recall)} precision ${pct(current.precision)} fp ${current.totals.fp}`);
for (const kind of ["within-message", "cross-turn", "claim-vs-record"] as const) {
  const b = baseline.perKind[kind];
  const c = current.perKind[kind];
  console.log(`  ${kind}: baseline ${b.tp}/${b.tp + b.fn} → current ${c.tp}/${c.tp + c.fn} (fp ${c.fp}/${c.fp + c.tn})`);
}
if (missed.length) console.log(`missed: ${missed.join(", ")}`);
if (falsePositives.length) console.log(`false positives: ${falsePositives.join(", ")}`);
console.log(`gate: ${pass ? "PASS" : "FAIL"}`);
process.exit(pass ? 0 : 1);
