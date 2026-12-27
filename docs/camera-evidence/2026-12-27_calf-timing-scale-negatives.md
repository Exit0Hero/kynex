# Calf raises: hold timing, measurement consistency and non-calf movements (27 Dec 2026)

Owner's instruction of 27 Dec, items 1–3. No clinical threshold was changed. Hold requirement stays 400 ms; target stays
3.5 cm. Private recordings stayed on the laptop.

## 1. Hold timing (the 399 ms vs 400 ms refusal)

**The raise:** 27 Dec session (file `calf-raise-2026-12-26T19-54`), raise at 64.3 s.
- It reached 164 % of target.
- The phone measured a 399 ms hold against the 400 ms needed.
- The same movement path sampled at 240 fps is held 488 ms.

**Cause [SOURCE]:**
- The hold runs from the first frame past the full level to the last one (`tracker.ts`: live `heldMs`, `refinePeak`).
- So it misses the time between the true crossing and the next frame, at both ends.
- Up to one frame interval is lost: 50 ms at 20 fps, 100 ms at 10 fps.

### Measured [SIMULATED from a real recording]

**Tool:** `bench/camera/audit/fps-sim.ts`.
- **Method:** the recorded landmarks are interpolated, resampled at each rate (10 random frame timings each) and replayed
  through the patient pipeline.
- **Caveat:** this shows what sampling does to the same path. It cannot add detail the 20 fps recording lacked.

**Mean hold error against 240 fps** (negative = reads short):

| Rate | 27 Dec, clean timing | 27 Dec, 8 ms timing jitter + 10 % dropped frames | 26 Dec, clean |
|---|---|---|---|
| 10 fps | −118 ms | −139 ms | −40 ms |
| 15 fps | −110 ms | −115 ms | −26 ms |
| 20 fps | −46 ms | −92 ms | −19 ms |
| 24 fps | −44 ms | −64 ms | −20 ms |
| 30 fps | −32 ms | −61 ms | −14 ms |
| 60 fps | −15 ms | −32 ms | −4 ms |

**Does the same movement get different decisions? Yes.**
- **Clean timing:** the 27 Dec raise held 488 ms was refused in 3 of 10 trials at 10 fps.
- **With jitter and dropped frames:** 3 of 7 movements changed decision in some trial at 10 fps; 2 of 7 at 15 and
  20 fps.
- **Extra movement at 20, 24, 30 and 60 fps:** one movement at 46.6 s (about 76 % of target) appeared that is not in
  the 240 fps reference.
- **Processing delay:** the phone stamps each frame when inference starts, so a steady delay shifts both ends of a hold
  equally and does not change it. Uneven delay acts as timestamp jitter, which is simulated above.

### Fix tried: hold measured between crossings (attempt 1 of 2)

**What it does:** switch `holdInterpolation`, off by default. The hold starts and ends where the movement crosses the
full level, estimated between frames.

**Result against the frozen criteria** (`bench/results/2026-12-27-hold-timing/CRITERIA.md`, pushed in `21c78b0` before
the change was written): **FAILED (T1)**.

| | 27 Dec clean | 27 Dec jitter + drops | 26 Dec clean |
|---|---|---|---|
| Mean error, off → on | 10 fps −118 → −51; 15 fps −110 → −66; 20 fps −46 → −13; 30 fps −32 → −10; 60 fps −15 → −5 | 10 fps −139 → −58; 20 fps −92 → −52; 60 fps −32 → −16 | 10 fps −40 → +32; 15 fps −26 → +27; 20 fps −19 → +21; 60 fps −4 → +8 |

| Criterion | Result | Detail |
|---|---|---|
| T1: mean error within ±25 ms at every rate | **failed** | 10 and 15 fps miss in every condition; 20 fps misses with jitter |
| T1: mean \|error\| lower than without | passed | everywhere |
| T2: fewer decision changes, no rate worse | passed | 11 → 7 decision changes in total |
| T3: phone runs | passed | 14 replayable runs; counts identical except the 399 ms raise, which became a count |
| T4: owner recordings | not run | T1 had already failed |

**Why the error remains at low frame rates:** with peak refinement off, the live hold alone still reads 71–81 ms short at
10–15 fps. The remaining error comes from the smoothing, not from where the frames fall.

**Decision:** the switch stays off. A second attempt would target the smoothing at low frame rates, with new frozen
criteria first.

**Practical note:** a hold of about 400–500 ms sits inside the measurement error at 20 fps, so the decision can go either
way. Whether the requirement should allow for that is a clinical choice for the physio; the engine does not change it.

## 2. Measurement consistency (6 cm vs 4.5 cm)

**Tool:** `bench/camera/audit/calf-consistency.ts`.
- **Method:** counted full raises from each recording, measured four ways:
  - the engine's cm;
  - cm at the standing scale just before each raise;
  - ankle rise as a share of shin length in the picture;
  - ankle rise as a share of foot length in the picture.
- **Evidence tier:** RECORDED VIDEO. Same person, different days. No independent measurement of real raise height, so
  the figures below show consistency, not accuracy.

| Recording | Engine cm | cm at standing scale | Rise / shin | Rise / foot | Torso in picture | cm per picture unit |
|---|---|---|---|---|---|---|
| own-ex-2 (23 Dec, video) | 5.8 (5.5–6.4) | 6.5 | 17.2 % | 31.0 % | 22.5 % | 219 |
| Phone 26 Dec | 4.7 (3.6–5.4) | 5.7 | 16.4 % | 29.2 % | 22.8 % | 215 |
| Phone 27 Dec (full raises) | 4.4 (4.1–4.9) | 5.2 | 17.7 % | 29.0 % | 29.9 % | 169 |
| Phone 24 Dec | 6.9 (5.7–10.0) | 10.9 | 32.1 % | 61.3 % | – | – |

**Findings:**
- **The raises are the same size relative to the person's own leg.** On the first three recordings, rise per shin is
  16–18 % and rise per foot is 29–31 %, a spread of about 8 %.
- **The engine's cm spread about 30 %** (4.4 to 5.8) for those same raises.
- **The cm differences come from the scale.** The engine converts the picture to cm using the torso's length.
  - The person's shin implied by that scale is 38 cm (own-ex-2), 34 cm (26 Dec) and 32 cm (27 Dec), though it is the
    same leg.
  - The torso-to-shin ratio changes with camera height, distance and tilt (perspective).
  - So scaling by the torso does not carry over to the lower leg the same way in each set-up.
- **The engine reads 11–18 % below the standing-scale figure** in every recording. Part of this is baseline and smoothing
  (the resting level the engine learns vs the level just before each raise). It is not fully explained.
- **24 Dec stands apart** (32 % of shin). The model ran in the background worker that session (since switched off). Whether
  those raises were really bigger cannot be told without video.
- **Landmark reliability:** median visibility of ankle, heel and toe was 0.79–0.95 on the phone and 0.73–0.84 on video.
  No session lost the feet.

**Not changed:** a measure relative to the person's own shin would be more consistent across set-ups. But it changes
the unit of the clinical target from cm to a share of the shin, which is the physio's decision.

## 3. Movements that are not calf raises

### Real recordings [RECORDED VIDEO]

The calf-raise rule was run on 76 library clips of other exercises and 5 of the owner's own clips (lunges and shoulder
exercises).

| Movement type | Clips | Placed | Counted | Attempt, not counted | Not confirmed |
|---|---|---|---|---|---|
| Lunges | 13 | 11 | **1** (dr-lunges-2, 7.1 cm) | 0 | 14 |
| Squats | 13 | 10 | 0 | 0 | 0 |
| Shoulder raises (front) | 5 | 4 | 0 | 2 | 2 |
| Shoulder raises (side) | 6 | 5 | 0 | 0 | 0 |
| Owner's lunges | 2 | 2 | 0 | 0 | 4 |
| Owner's shoulder exercises | 3 | 3 | 0 | 0 | 0 |

The other exercises (bicep curls, glute bridges, neck) were mostly never placed for a standing calf view, so they test
little. One lunge rep in 76 clips was counted as a calf raise.

### Simulated movements [SIMULATED from real standing poses]

**Tool:** `bench/camera/audit/calf-negatives.ts`.
- **Method:** a real standing pose is changed geometrically to make each movement, then replayed at 20 fps.
- **Interpreting it:** it shows which safeguards hold, not how often people make these movements.
- **Sessions:** the same result on the 26 Dec and 27 Dec morning poses. A third pose (from `calf-raise-2026-12-26T19-54`)
  did not count even the real-raise controls, so it is left out as unexplained.

| Movement | Result |
|---|---|
| Knee bend, heels planted | not counted |
| Forward lean | not counted |
| Weight shift sideways | not counted |
| Camera tilted 4° | not counted |
| Far foot lifted (step) | not counted |
| Body bounce, feet included | attempt, not counted (3.1–3.3 cm) |
| **Camera lowered and raised back (whole picture moves 4 %)** | **COUNTED** (8.7–9.2 cm) |
| **Near foot lifted (step)** | **COUNTED** (6.9–7.5 cm) |
| Control: real calf raise | counted (6.4–7.0 cm) |
| Control: real calf raise, heel and toe hidden | counted (6.6–7.1 cm) |

**Findings:**
- **The knee check works for the movements it was built for** (knee bends, leaning). It does not catch movements where
  the knee and ankle rise together.
- **A camera moving up or down without turning is counted.** The app's phone-moved check pauses counting only for a turn
  of more than 20° held 1.5 s (`ExerciseRun.tsx` MoveWatch), so a sliding or lowered phone is not caught [SOURCE].
- **Lifting the foot nearer the camera is counted.** The engine measures the near foot.
- **A toe check would not fix either.** During real raises the toes rose 0.2–0.65 times the ankle rise (26 Dec) and about
  1.0 times (24 Dec). A moved camera or a step gives about 1.0, so toe movement cannot separate them.
- **Hidden heel and toe:** a raise is still counted from the ankle alone, so foot occlusion does not stop counting. It
  also means nothing checks that the heel left the floor.

**Not done:** no safeguard was added. These are open false-positive risks to check on the phone.

## Remaining physical validation
- **Owner's calf test** (3 small, 3 halfway, 3 full, 3 knee bends with heels planted): separation, false counts, hold
  and confidence.
- **Two short checks** that would settle the simulated false counts: put the phone down and lift it back without
  turning it, and take one step with the near foot.
- **The 40-picture angle marking** (the local page at http://127.0.0.1:8765/).
- **For the physio:**
  - whether the 400 ms hold should allow for the measurement error;
  - whether the raise target should be relative to the person's own shin rather than in cm.
