# The seven miscounted clips, and candidate FP (rest before the first rep): frozen criteria (25 Dec 2026)

Owner request (25 Dec 2026): 29/36 exact is not the target. Investigate each failing clip, find the mechanism, and
prioritise fixes without regressions.

## Diagnosis (RECORDED VIDEO; engine trace via `TRACE=<clip>` in bench/camera/eval-videos.ts)

| Clip | Split | Label → count | Mechanism | Engine fault? |
|---|---|---|---|---|
| dr-squat-12 | held-out | 3 → 0 | Ankles out of frame at the bottom for the whole clip, so the starting position is never accepted | No: the knee angle needs the ankle; correct refusal. The clip fails the setup protocol. |
| dr-squat-13 | held-out | 5 → 0 | Same (ankles cropped) | No |
| dr-squat-10 | held-out | 4 → 0 | Moving camera crops the feet (label is ±1) | No |
| dr-calf-raises-11 | held-out | 6 → 0 | No standing rest anywhere (raising from frame 1); already recorded as not a usable count test (labels.tsv, 21 Dec) | No |
| dr-shoulder-flexion-1 | dev | 3 → 0 | Instructional edit. Rep 1 is reset by a camera cut at 14.9 s while at the top. Reps 2–3 are filmed after a cut to a front view, so "needs a side-on view" withholds them. | No: the view rule protects the measurement. A patient's fixed phone cannot cut. |
| dr-squat-7 | dev | 6 → 5 | The first squat began before tracking could start (placement accepted at 1.0 s, mid-descent). The part seen was too short, so it was rejected as "too quick". | No: an unobserved start is correctly not counted. |
| **dr-lunges-7** | dev | 4 → **5** | The clip opens with the person down in a lunge. The starting position is accepted at 1.0 s while they are still rising, and the rise is counted as a rep (rep 1: 1.0–2.6 s, shallowest of the five, 85°). | **Yes: an over-count** |

So 6 of the 7 misses are correct refusals on clips that break the recording protocol, or start before tracking can.
The one engine fault is an over-count, which is the more dangerous direction clinically.

**Cause in the code (SOURCE, tracker.ts ~1109):** after a *re*-placement a rep may start only once the rest zone has
been seen (Camera sprint C, Defect A attempt 3). On the *first* placement that guard is not applied, so a placement
accepted mid-movement lets the remainder of that movement count.

## Candidate FP (tracker option `restBeforeFirstRep`, default off; research only)

Apply the existing re-placement guard (`rearm`) at the first placement too. No new constants: the same rest-zone or
steady-at-return-level release as after a re-placement.

## Acceptance criteria (frozen before implementation), baseline = option off

- **FP-1** Labelled clips: no clip worse; exact ≥ 29/36; total error ≤ 23.
- **FP-2** The 13 negative clips: 0 false reps.
- **FP-3** Unlabelled clips: every count change is listed. Each lost rep must be confirmed from the video as a movement
  already under way when tracking started, otherwise fail.
- **FP-4** Built two-person videos (4 sets): reps per scenario unchanged, and reps by a non-patient not higher.
- **FP-5** Unit tests:
  - placement accepted mid-movement: no rep until rest has been seen;
  - placement at rest: the first rep is counted as before.
- **FP-6** Option off: identical to the baseline (all existing tests, identical benchmark table).
- Held-out clips are only reported (none of the four can change, since none is placed). Two attempts at most.

## Attempt 1 result: FAILS FP-1

Labelled reps went from 29/36 (error 23) to 26/36 (error 26).
- **Fixed:** dr-lunges-7, 5 → 4.
- **First rep lost:** dr-lunges-2 (val), dr-lunges-8 (val), dr-squat-8 (dev) and dr-squat-3 (held-out), plus
  dr-lunges-13 (unlabelled, 13 → 12).

In those clips the first descent had begun just before the starting position was accepted. The rest zone is not seen
again until after the descent, so the whole first rep was withheld.

What separates them (trace, phase at placement):
- **dr-lunges-7:** already *returning* (progress 1.00, "return"). The deepest point was before tracking.
- **The four losses:** still *descending* ("out", progress 0.45–1.00). The deepest point is seen.

## Attempt 2 (materially different rule), frozen before implementation

Option `unseenPeakFirstRep` (default off), replacing attempt 1 (which is kept off):
- The first movement cycle after the *first* placement is not counted when its deepest point lies within **150 ms**
  of the cycle's first observed frame. That means the movement was only seen on its way back, so the deepest point
  was never observed.
- It becomes an "uncertain" event, not a rep.
- Later cycles and re-placements are unchanged.

Criteria FP-1 to FP-6 above apply unchanged.

**Disclosure:** the rule uses what attempt 1 revealed on two validation clips (lunges-2, lunges-8), so those two are no
longer independent tests of it. The held-out clip squat-3 still is.

## Attempt 2 result: FAILS FP-1. Candidate FP closed (both attempts used).

Labelled reps: 28/36, error 24.
- **Fixed:** dr-lunges-7, 5 → 4.
- **First rep lost:** dr-squat-8 (dev, 6 → 5) and the held-out dr-squat-3 (6 → 5).

These are fast squats (about 0.7 s) whose bottom falls right at the moment tracking starts. From the trace they cannot
be told apart from dr-lunges-7's unseen bottom.

Other changes are all "uncertain" events, with no count changing:
- dr-glute-bridges-6, dr-lunges-9, dr-shoulder-abduction-4, dr-lunges-13: count unchanged;
- dr-squat-7: count unchanged.

Both options (`restBeforeFirstRep`, `unseenPeakFirstRep`) stay in the experimental engine, off and unwired, so the
results can be reproduced. With them off, the benchmark table is byte-identical to the baseline.

**Where the remaining accuracy gains are:**
- 6 of the 7 misses are clips that break the recording protocol (feet cropped, edit cuts, no still start) or start
  exercising before tracking can begin.
- They cannot be "fixed" without counting movement the engine did not see.
- The benchmark needs clips recorded to the protocol (2026-12-25 two-person protocol and TRUTH-SET-KIT) so its misses
  reflect the engine rather than the stock footage.
