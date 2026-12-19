# Fast reps rejected as "too quick": frozen criteria (20 Dec 2026)

Frozen before code. At most two attempts (AGENTS.md).

## Problem (reproduced)

- RECORDED VIDEO, independently labelled: `Squat (7)` (owner's Drive dataset, 6 squats of about 1.3 s, joints visible in
  100% of frames): **0 of 6 counted**; every rep closed with "movement too quick to be a rep".
- SIMULATED: 17 of 71 fast partial squats at 30 fps missed for the same reason (`docs/CAMERA-PROGRESS-LEDGER.md` section 5).

Root cause (SOURCE, `tracker.ts` closeRep): `minRepMs` is checked on `t - startT`, the time between the start threshold
(progress 0.35 for the squat) and the return threshold (0.15). A 1.3 s squat spends only about 0.6 s between them, so the
squat's 900 ms minimum rejects it. The minimum was meant to reject jerks and sways, not ordinary brisk reps.

## Change (attempt 1)

The minimum is checked on the whole movement: from the last frame in the rest zone before the rep (progress at or below
the return level) to the return. Nothing else changes: thresholds, `minRepMs` values, partial/full levels, corroboration,
the stepping rule and the recorded rep times (`startMs` stays the start-threshold time).

## Criteria

- **RD-1 (RECORDED VIDEO, labelled):** `Squat (7)` counts at least 5 of 6. On the 11 labelled Drive clips, no clip counts
  more than its label (no new over-count) and the total |count error| falls (baseline 19).
- **RD-2 (SIMULATED, 2,160 sequences):** precision 100%, 0 false reps, recall above 95.4%, full ok not below 98.8%.
- **RD-3 (RECORDED VIDEO, unlabelled):** on the 21 demo videos and 50 Drive clips no exercise's count rises by more than
  its label allows where labelled; every change listed.
- **RD-4:** typecheck, all tests, build. A unit test: a 1.3 s squat cycle counts; a 250 ms spike above the start level does
  not.
