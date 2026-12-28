# Whole-rep identity check on today's one-person camera (WR): frozen criteria (29 Dec 2026, before any run)

Owner instruction (29 Dec): "Yes, freeze criteria" for the roadmap's P0 candidate. Origin: in the closed multi-person
test, discarding every rep whose span contained an identity doubt removed all wrong-person reps
(`2026-12-29-multi-person/RESULT.md`). Here the same check runs on the patient camera's own signals, with no second
model and no detector. At most two attempts; patient camera unchanged during the experiment.

## Design (attempt 1)
Today the tracker already drops a rep in progress after a gap of ≥ 1 s or a re-acquisition. WR adds: **a full rep is
committed only if, between its start and end, every frame had an accepted pose and the identity guard raised no
doubt.** Doubt = a frame with no accepted pose (any length, including the guard withholding a frame), or the guard's
`needsVerification` or `needsReadiness`. A rep failing the check is discarded: not counted, no angle stored, no fault
reported. Nothing else changes: no landmark is altered and the decision happens on the rep's last frame, as today.

Bench-only first: replay V = -4 with `WR=1`, `eval-videos.ts WR=1`, synthetic pipeline `--whole-rep`.

## Rules (limits fixed now)
| Rule | Measure | Limit |
|---|---|---|
| WR-1 | committed reps involving the wrong person, composites, **including same-spot swaps** | 0 (today 1) |
| WR-2 | form faults reported on wrong-person frames, composites | 0 (report today's) |
| WR-3 | wrong-person frames reaching the tracker | report only: WR decides at the rep level, so this is expected to stay at 196 |
| WR-4a | real clips exact / total error | ≥ 28 / 36 and ≤ 24 (today 28 / 24) |
| WR-4b | single-person real clips with the same count as today (dr-squat-2, -3 excluded) | ≥ 97 % |
| WR-4c | composites alone / background / reflection | no rep lost vs today |
| WR-4d | synthetic suite (2,160 sequences): precision / false reps / recall | 100 % / 0 / ≥ 98.3 % (today 98.8 %) |
| WR-4e | occlusion sweep and gap sweep | report reps changed |
| WR-5 | ROM: angle peak of every committed rep | identical to today's for the same rep |
| WR-6 | cost and latency | ≤ 0.01 ms per frame; no landmark change; no later decision than today |

If attempt 1 passes, the next step (owner's decision) is a tracker option `wholeRepIdentity`, off by default, with unit
tests and a phone check before any patient use. Real two-person recordings remain required before clinical use.
Evidence tiers: RECORDED (composites, real clips), SYNTHETIC (suite, sweeps).
