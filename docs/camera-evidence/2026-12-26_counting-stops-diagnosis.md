# Rep counting stopping midway: reproduction and root causes (26 Dec 2026)

**Owner's problem 2.** Earlier work was checked first:
- the 24 Dec session diagnosis;
- the missed-reps dropout criteria (candidate A closed, B withdrawn);
- the brief-loss rule (failed);
- the first-placement fix (closed).

None of it is repeated here.

## Evidence used (all existing)

- **The owner's phone diagnostics from 24 Dec:**
  - lunges, 201 s and 88 s;
  - calf raises, 138 s;
  - squats, eight sets.
- **Replay:** `bench/camera/replay-diag.ts` replays them exactly; all live counts are reproduced (lunges 15 / 15 and
  20 / 19, calf raises 6 / 6, squats 10 / 10).
- **Trace:** new `TRACE=1` prints the tracker's state twice a second.
- **Recordings:** the paired one-person / two-person extraction of 104 recordings (25 Dec).

## Cause 1: the pose model sees nobody for about 1 s (stage: raw pose model, then session management)

- **Reproduced in the 24 Dec lunge session:**
  - all three missed lunges fall on gaps of 0.9–1.2 s, mostly while rising, with a bright doorway behind;
  - after a gap of 1 s or more, the identity guard asks for a readiness check;
  - the tracker drops the rep under way and asks for the start position again.
- **That reset is an identity safeguard,** and loosening it was rejected twice (brief-loss rule; candidate B). It stays.
- **New (RECORDED VIDEO, same frames):** the model's "nobody" gaps are fewer in one-person mode, which is now the
  patient default (51b5864).

  | | One-person | Two-person |
  |---|---|---|
  | Gaps of 0.3 s or more, 104 clips (first 40 s) | **127** | 175 |
  | Gaps of 1 s or more, 104 clips | **42** | 53 |
  | Gaps of 0.3 s or more, 69 clips full length | **107** | 139 |
  | Gaps of 1 s or more, 69 clips full length | **30** | 37 |
  | Clips with more gaps in two-person mode | 13–18 | |
  | Clips with fewer gaps in two-person mode | 1 | |

- **Not yet known:** how much of the phone's doorway dropout this removes. The 24 Dec files were recorded in
  two-person mode and have no video to re-run.

## Cause 2: a rep that never ends (stage: rep-counting logic), calf raises

- **Reproduced in the 24 Dec calf-raise session** (`TRACE=1`, exact replay):
  - from 20.1 s to 44.2 s the tracker stays in "returning" for **24 s**;
  - the heel-height reading goes up and down with each raise (peaks 4–21 cm) but its low points stay at 1–3 cm,
    never back under the start level the rep needs to finish;
  - every raise in those 24 s is swallowed into one "rep", which is then refused as uncertain (a 21 cm "rise" is
    beyond the 10 cm heel-raise limit).
- **In the session:** three such stuck stretches (longer than 6 s) and 6 refusals, against 6 counted raises.
- **None in the lunge or squat sessions** (longest cycle 1.5–3.5 s).
- **Recordings:** stuck stretches of 6–19 s appear in 9 clips, glute bridges, shoulder raises and lunges among them.
  The labelled ones count correctly, and the rest have no label, so their effect is unknown.
- **Why it happens:**
  - calf raises are measured from the ankle's height in the picture, which drifts when the person sways or moves
    slightly;
  - squats and lunges already have a rule for people who never reach the nominal resting value (`restAdapt`: a rep
    ends at a low point within a band of the rest value);
  - calf raises do not.
- **Calf raise is still a draft calibration.**

## What is needed to fix and validate either cause

- **Owner counts are needed as ground truth.** Only one positive calf-raise clip is labelled, and the app's own count
  cannot be used.
- **One short phone session settles both causes** (see the owner's message of 26 Dec):
  - 20 alternating lunges at the same doorway spot as 24 Dec;
  - 15 calf raises, side-on;
  - in the patient camera, with diagnostics on and one-person mode (now the default);
  - the owner counts their own reps.
- **Cause 1 is then measured** as dropouts per minute against 24 Dec.
- **Cause 2's fix is then frozen** and judged on that file, replayed exactly, with the 24 Dec calf file as
  development data.

## Owner decision (26 Dec): use the earlier recordings, no new session

- **Cause 1 (dropouts):** the one-person improvement is measured on recordings only (table above). It cannot be
  measured on the phone from the 24 Dec files, which were recorded in two-person mode and have no video. It will show
  in the next diagnostics the owner saves in normal use. No change is proposed.
- **Cause 2 (calf raise):** fix candidate CR, frozen below before it is built or run.

## Calf-raise candidate CR, attempt 1 (frozen 26 Dec 2026, before building)

- **Change:** the calf-raise rep rule gets `restAdapt: 1.75` (cm), the engine's existing rule for people who never
  get back to the nominal resting value (squats and lunges use it).
- **Effect:** a low point no higher than half the 3.5 cm target, followed by a rise, ends the rep there and starts
  the next. A heel lowered at least halfway between raises counts as "back down".
- **The value is chosen from the target, not tuned on any recording.**
- **Calf raise only:** no other exercise, threshold or safeguard changes.

**Data:**
- **Development, no ground truth:** the 24 Dec calf-raise phone file.
- **Ground truth:**
  - owner clips own-ex-2 (6 correct raises) and own-ex-3 (0, wrong form), counted by the owner before any engine
    output was seen;
  - Drive calf raises (11) (6, labelled);
  - the 13 Drive calf-raise negatives (0).
- **Landmarks:** one-person (the patient setting since 51b5864).

**Baseline today:** own-ex-2 5 / 6; own-ex-3 2 full; calf raises (11) 0 / 6; negatives all 0; labelled benchmark
28 / 36, error 24.

| | Required |
|---|---|
| CR-1 | 24 Dec calf file: stuck cycles longer than 6 s go from 3 to 0; uncertain refusals not more than 6 |
| CR-2 | own-ex-2: 5 or 6 full |
| CR-3 | own-ex-3 (wrong form): full reps not more than 2 |
| CR-4 | calf raises (11): not fewer than 0, not more than 6 |
| CR-5 | 13 negatives: 0 full reps each |
| CR-6 | every non-calf clip and every phone squat or lunge file: counts identical (calf-only change) |
| CR-7 | unit test for the stuck case, and `pnpm check` |

**At most two attempts.** If both fail, calf raises keep today's rule and this file says why.

### CR attempt 1 result (26 Dec 2026): FAILS CR-1 and CR-3. Reverted

| | Result |
|---|---|
| CR-1 phone calf file | **FAIL:** stuck cycles 3 → 2 (longest 27 s); uncertain refusals 6 → 16 |
| CR-2 own-ex-2 | 5 → 5, pass |
| CR-3 own-ex-3 (wrong form) | **FAIL:** 2 → 3 full |
| CR-4, CR-5 | calf raises (11) 0 → 0; negatives all 0: pass |
| CR-6 | every other clip identical; labelled benchmark 28 / 36, error 24: pass |

**What the raw points show (development file, 15–30 s):** during what the tracker reads as 4–21 cm "raises", the
**toe point rises by the same amount as the ankle**, and so do the knee and the hip; the torso length jumps (0.21–0.28).
- **The whole skeleton is jumping up and down in the picture.** In a heel raise the toes stay on the floor.
- This file was recorded in two-person mode, whose crop jitter is the skeleton-jitter root cause.
- **The calf-raise reading (the ankle's height in the picture) reads whole-body jumps as heel raises.** Rest-level
  rules cannot fix a reading that is wrong. The stage is the measurement, fed by the pose model's jumps.

## CR attempt 2 (frozen 26 Dec 2026, before building; the last allowed attempt)

- **Change (calf raise only):** measure the heel raise as the rise of the ankle **above the toe of the same foot**
  (toe y − ankle y in the picture, against its standing value, converted to cm as today), instead of the ankle's
  absolute height.
  - In a heel raise the foot pivots about the toes, so this distance grows.
  - A whole-body jump, sway or camera movement moves both points together and cancels out.
- **Unchanged:** every other part of the calf-raise rule (rest floor, target 3.5 cm, hold, corroboration by the knee,
  10 cm limit, knee-bent fault) and every other exercise.
- **No tuned value:** `restAdapt` is not used.
- **Same criteria CR-1 to CR-7, same data, same baseline.**
- **If attempt 2 fails,** calf raises keep today's rule. One-person mode (now the default) should still reduce the
  whole-body jumps at their source. That stays unmeasured on the phone until new diagnostics exist.

### CR attempt 2 result (26 Dec 2026): FAILS CR-1 and CR-3. Reverted; CR is closed

| | Result |
|---|---|
| CR-1 phone calf file | **FAIL:** stuck cycles 3 → 2 (longest 24 s → 9.5 s); refusals 6 → 1 (pass) |
| CR-2 own-ex-2 | 5 → 5, pass |
| CR-3 own-ex-3 (wrong form) | **FAIL:** 2 → 3 full |
| CR-4, CR-5 | calf raises (11) 0 → 0; 13 negatives all 0: pass |
| CR-6 | every other clip identical; labelled benchmark 28 / 36, error 24; phone lunge and squat replays identical: pass |

- **Calf raises keep today's rule.**
- **What attempt 2 showed:** measuring against the toe removed most of the false "raises" (refusals 6 → 1, longest
  stuck stretch 24 → 9.5 s). This supports whole-skeleton jumps as the main cause in that file.
- **What remains:** the jumps themselves, which one-person mode (patient default since 51b5864) reduced 7× on the
  owner's phone when standing still.
- **Not validated:** whether calf-raise counting now works in practice. That needs one new calf-raise diagnostics file
  from the phone, which the owner chose not to record now.

## Phone check, 26 Dec 2026 evening (PHYSICAL, real app, one-person mode)

**Session:**
- the owner ran the real patient app from the laptop build (ce9c930), diagnostics on, `twoPersonDetection: false`
  confirmed in the file;
- one diagnostics file with two exercises: forward lunges (run 0), then calf raises (run 1);
- the owner was asked for 20 lunges and 15 calf raises;
- **the owner's own counts are not received yet**, so the comparison with what was done is open;
- `replay-diag.ts` now takes `RUN=<n>` to pick an exercise inside one file;
- the file stays in `data/diag-2026-12-26/`, outside git.

| | 24 Dec (two-person mode) | 26 Dec (one-person mode) |
|---|---|---|
| Lunges counted | 15 (3 missed on model dropouts) | **20**; exact replay 20, same times |
| Calf raises counted | 6 of 15 shown, 7 refused, counter stuck for 24 s | **15**, no refusals; exact replay 15, same times |
| Stuck reps (over 6 s) | lunges 0, calf raises 3 | **0 and 0** (longest 2.0 s and 3.5 s) |
| Model "nobody" gaps of 0.3 s or more while counting, person in view | lunges 2.9 and 3.2 per min, calf raises 2.4 per min | **0 in 85 s and 0 in 56 s** |
| Gaps of 1 s or more while counting | lunges 1.3 per min, calf raises 1.0 per min | **2, both when the owner stepped out of the picture** (176 s, "I can't see you"; the app asked for the start position again, as designed) |
| Frame rate | about 14 per second | about 20 per second |

**Owner's screen recording of 24 Dec** (10.40 PM): the counter stays at 6 of 15 for most of the clip while the owner
keeps raising, and it ends "6 of 15 reps completed, 7 the camera could not confirm". This confirms on video the stuck
calf-raise rep found in that file.

**Limits:**
- one session;
- the spot and light are not known to be the same as 24 Dec;
- the lunges' leg attribution read R, R, R, R, L, L, R, L, …, not strictly alternating. Whether the owner alternated is
  not known, and a side view cannot show it.

**New problem seen: getting started took 2 minutes.** Before the first lunge counted (131 s), the app spent about
130 s on setup:
- feet out of the picture ("feet too close to the bottom");
- "Your phone has moved" twice;
- "I can't see you" twice;
- the person-check refusing frames as malformed (49) or the wrong size (45).

This is the next thing to look at, with this file as the reproduction. It is not a counting failure.

**Owner's counts (26 Dec, given after seeing the app's totals): 20 lunges and 15 calf raises.**

**Verdict:** exact on both exercises.
- Counting did not stop and missed nothing in this session, against 3 missed lunges and 9 missed calf raises on 24 Dec.
- **Tier:** PHYSICAL, one session, one person, one phone (Android).
- **What is not yet shown:** the same result in other rooms and light, other phones and other exercises. The 2-minute
  setup before counting started also remains.
- Problem 2 is resolved for this session and is not yet a general result. It reaches patients only when PR #60 is
  merged with the owner's approval.

### The 2-minute setup before the first lunge (26 Dec, same file)

**Time split (0–130.5 s):**

| | Seconds |
|---|---|
| Pose model found **no person in the picture** | **125** |
| Person found but refused by the person check | 1.2 |
| Person accepted, body part out of the picture | 0.9 |
| Accepted, not yet in the start position | 1.0 |
| Ready | 2.2 |

**What the points show:**
- **0–5 s:** the owner is fully in view but close: ankles at 93–97 % of the picture height, past the 0.90 foot-room
  limit, which is kept on purpose. The app asked to step back, or to move the phone.
- **5–125 s:** no person in almost every frame (0–15 of about 200 per 10 s). The few frames with a person show
  **upside-down or partial bodies** (ankles above the head at 46 s and 86 s; legs off the picture at 67 s). The app
  said "Your phone has moved" at 78 s and 98 s, and the brightness stayed normal.

  This is what a phone being picked up, turned and set down again looks like. It is not a person standing in view and
  being missed.
- **From 129 s:** the owner stands upright, smaller in the picture (further away), and placement is accepted within 1 s.

**Stage:** setup. The phone was being repositioned after the foot-room request. The 0.90 limit and the identity checks
did not hold anything up: the person check refused 1.2 s in total.

**No camera defect is shown, so no change is proposed.** One possible improvement would make that first reframe easier,
for example asking for one step back before suggesting moving the phone. That is a guidance change for the owner to
decide, and any screen change needs mockups first (D-055).

**Owner confirmed (26 Dec):** the phone was picked up and repositioned during that time.
