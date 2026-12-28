// Whole-rep identity check (29 Dec 2026): from the live engine to what is saved and shown. A discarded movement must
// leave no measurement in the saved result (reps, best range, quality, fault counts, form episodes, unconfirmed list),
// the patient's summary or the clinician report; it appears only as a number of movements the camera could not confirm.
import assert from "node:assert/strict";
import { test } from "node:test";
import { ExerciseTracker, getExercise } from "@kynex/motion-experimental";
import { makeFrame } from "../../../../lib/motion-experimental/test/synthetic.ts";
import { summarise, summaryLines } from "./exercise-summary.ts";
import { discardedCount, unconfirmedLines, unconfirmedOf } from "./unconfirmed.ts";

const DT = 62;
function session(on: boolean, missInSecond: boolean) {
  const tr = new ExerciseTracker(getExercise("squat")!, { resetCycleOnReacquisition: true, wholeRepIdentity: on });
  let t = 0;
  const stand = (ms: number) => { for (const end = t + ms; t < end; t += DT) tr.update(makeFrame(t, { kneeFlex: 0 })); };
  const squat = (miss: boolean) => {
    const seq = [...Array.from({ length: 19 }, (_, i) => i * 5), ...Array.from({ length: 19 }, (_, i) => 90 - i * 5)];
    seq.forEach((a, i) => { t += DT / 1.5; if (miss && i === 19) tr.miss(); else tr.update(makeFrame(t, { kneeFlex: a })); });
    stand(1500);
  };
  stand(2500);
  squat(false);
  squat(missInSecond);
  squat(false);
  return tr.finish();
}

test("records: a discarded movement leaves no measurement in the saved result", () => {
  const off = session(false, true), on = session(true, true), clean = session(true, false);
  assert.equal(clean.reps.filter((r) => r.full).length, 3, "control: three clean reps count");
  assert.equal(off.reps.filter((r) => r.full).length, 3, "option off: unchanged (the 1-frame loss is not a gap)");
  assert.equal(on.reps.filter((r) => r.full).length, 2);
  assert.equal(on.discarded?.length, 1);
  assert.equal(on.uncertain.length, 0);
  assert.deepEqual(unconfirmedOf(on.uncertain, (x) => x), {}, "nothing saved in the clinician's unconfirmed list");
  assert.equal(discardedCount([{ r: on, goT: 0 }]), 1);
  // The kept reps are the clean ones, with the same peaks as with the option off.
  const keptPeaks = on.reps.map((r) => r.peak);
  assert.deepEqual(keptPeaks, [off.reps[0]!.peak, off.reps[2]!.peak]);
});

test("summary and report: the patient sees 2 completed and 1 the camera could not confirm; no range or form from it", () => {
  const on = session(true, true);
  const s = summarise({
    kind: "reps", target: 3, reps: on.reps as never, uncertain: on.uncertain.length + discardedCount([{ r: on, goT: 0 }]),
    holds: [], trackingLosses: 0, lostSeconds: 0, visibleRatio: 1, faultText: (id) => id,
  });
  assert.equal(s.completed, 2);
  assert.equal(s.uncertain, 1);
  const lines = summaryLines(s, "reps", "en").join(" | ");
  assert.match(lines, /1 movement the camera could not confirm \(not counted, not your fault\)/);
  assert.deepEqual(unconfirmedLines(unconfirmedOf(on.uncertain, (x) => x).unconfirmed), [], "the report lists no range for it");
});
