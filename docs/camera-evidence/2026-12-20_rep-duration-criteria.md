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

## Attempt 1 result (before attempt 2, recorded unchanged)

Whole-movement duration alone: `Squat (7)` still 0 of 6. The trace shows each squat leaves the rest zone and returns in
about 0.73 s (e.g. rest at 2,000 ms, return at 2,733 ms), so the squat's own 900 ms minimum still rejects it. Labelled
total |error| 19 -> 18 (`Squat (8)` +1). RD-1 failed.

## Attempt 2 (last attempt allowed)

Attempt 1 plus the squat's `minRepMs` 900 -> 600 ms on the whole movement: a full down-and-up squat faster than 0.6 s is
still rejected. Criteria RD-1..RD-4 unchanged.

## Attempt 2 result: RD-1 PASS, RD-2 FAIL -> reverted, owner decision

- RD-1 (labelled Drive clips, 11 clips / 32 reps): `Squat (7)` 0 -> **5 of 6**; total |count error| 19 -> **12**; no clip
  counts above its label. Unlabelled `Squat (9)` 1 -> 2.
- RD-2 (SIMULATED 2,160): recall 95.4 -> **98.8%**, full ok 98.8% unchanged, precision 100.0 -> 99.9%: **2 false reps**,
  both partial attempts, both a slow partial squat (5 s) split into two recorded partials by a depth spike that dipped the
  signal into the rest zone (`squat spikes slow 25fps` seed 101, `squat combined slow 10fps` seed 104). Counts unchanged
  (partials are not counted), but the patient could hear the partial cue twice.
- Two attempts used; the code is reverted (AGENTS.md anti-loop rule). Proposal for the owner: accept attempt 2 (real
  fast squats counted; a rare duplicate partial cue under heavy synthetic noise), or allow a third attempt that also
  requires the return to the rest zone to last at least 2 frames before a new rep may start.
