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
