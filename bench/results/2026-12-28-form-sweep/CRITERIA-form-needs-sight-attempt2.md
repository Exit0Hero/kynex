# "Good form" needs an unbroken look, attempt 2: frozen criteria (28 Dec 2026, before code)

Attempt 1 failed R1 (`RESULT-form-needs-sight-attempt1.md`): not-seen frames reset a fault's confirmation.

**Change (attempt 2, same switch `formNeedsSight`, off by default):** attempt 1, plus: a frame on which the check is
not seen (view outside the gate, landmark not reliable, D-FORM-1 not assessable) **pauses** the fault's confirmation
instead of resetting it: the hit streak keeps its start time and frame count, and the not-seen frame is not a hit. A
seen frame without the fault still resets it, as today; so does a tracking gap (non-consecutive frame), a
re-acquisition or a side change, as today. Confirmation still needs 400 ms and 3 hit frames. No limit changes.

## Pass rules (identical to attempt 1)
- **R1:** switch on: the form sweep has no F1 and no F2 failure for the 4 judged pairs.
- **R2:** switch on: at the intended view (0 or 90 deg), every rep reading that was "ok" or "fault" with the switch off
  is unchanged.
- **R3:** switch off: form sweep and all 65 clips identical. Switch on: every clip's full / partial / uncertain counts
  identical; no reading changes between "fault" and "ok"; readings that move from "ok" to "not-assessed" on real clips
  are reported per exercise.
- **R4:** unit test: a clear fault with the check seen in 200 ms bursts never reads "ok"; seen throughout it reads
  "fault". `pnpm check` passes.

Last allowed attempt. If it fails, the switch stays off and the item closes with the defect documented.
