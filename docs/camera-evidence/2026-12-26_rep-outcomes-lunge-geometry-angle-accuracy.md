# Rep outcomes, lunge geometry and joint-angle accuracy (26 Dec 2026)

**Owner's instruction, 26 Dec:**
- separate attempted, detected, range achieved, range not achieved, incorrect technique and insufficient tracking
  confidence;
- check whether lunge geometry can be measured;
- validate angle accuracy against an independent reference;
- validate counting on the phone before calling it solved.

No clinical threshold has been assigned or changed.

## 1. Rep outcomes: what existed, what was missing, what was added

| Owner's category | Where it is recorded | Patient sees | Clinician sees |
|---|---|---|---|
| Repetition attempted | every movement that reached half the target: partial, counted or unconfirmed | – | totals |
| Repetition detected | `classification` completed / completed-deviation / partial | counter (counted only) | per rep |
| Prescribed range achieved | `reached` per rep against `target.goal`, `tolerance`, `rangeLevel` (saved since 12 Dec) | counted | "counted" |
| Prescribed range not achieved | `classification: partial`, `progress` (fraction of the goal) | live line "Not the full range: go a little further"; end screen "9 partial (not the full range)" | "target not reached" |
| Incorrect technique | `faults`, `formEvents` (counted anyway, FIX-09) | live correction, rep notes | per rep |
| Insufficient tracking confidence | engine `uncertain` with a reason | end screen "could not confirm (not your fault)" | **was a count only** |

**Added (d5e5e11):** each unconfirmed movement is now saved with its time, side, how far it went (fraction of the goal)
and the reason. The clinician report lists them, for example: "18.0 s, left: no forward step seen (reached 62 % of the
goal)". This is in the API contract, with a save and read-back test and a limit of 100. Counting is unchanged.

**Still not on screen during the exercise:** the counter shows counted reps only. A patient doing 9 short raises sees
"0 / 10" and a brief line after each one. Showing the movements seen and the share of the target reached changes the
camera screen, so mobile and PC mockups go to the owner first (D-055).

## 2. Lunge geometry: can the camera measure it reliably?

**Data:**
- 90 lunge bottoms in 15 recordings: 13 library clips plus the owner's correct and wrong lunges;
- each frame was run through the pose model twice, independently (one-person and two-person input crop, same frames);
- `bench/camera/lunge-geometry.ts`; numbers in `bench/results/2026-12-26-lunge-geometry/`.

**Method:**
- front and back leg are decided by position, so a left/right label swap does not matter;
- lengths are in torso lengths, so they do not depend on the camera distance;
- "retest" is the difference between the two model runs on the same frame;
- "hold" is the spread over 0.3 s at the bottom.

**These are repeatability figures, not accuracy.**

| Measure | Seen | Retest: typical / worst 10 % | Hold: typical / worst 10 % | Verdict (repeatability only) |
|---|---|---|---|---|
| Foot spacing (picture) | 98 % | 0.03 / 0.20 torso | 0.03 / 0.47 | usually repeatable; occasional large jumps |
| Foot spacing (model 3D) | 98 % | 4 / 13 cm | 4 / 19 cm | the same |
| Back-knee height above the floor (picture) | 92 % | 0.03 / 0.20 torso | 0.06 / 0.16 | usually repeatable; occasional large jumps |
| Back-knee height (model 3D) | 92 % | 2 / 10 cm | 3 / 11 cm | the same |
| Front knee angle (picture) | 93 % | 3° / 13° | 5° / 29° | typical 3–5°; worst 10 % too large for a per-rep judgement |
| Back knee angle (picture) | 93 % | 3° / 14° | 5° / 23° | the same |
| Trunk lean (compensation) | 98 % | **1° / 3°** | 1° / 3° | **repeatable** |
| Front knee ahead of the toes (compensation) | 92 % | 0.03 / 0.14 torso | 0.04 / 0.36 | usually repeatable; occasional large jumps |

**What this means:**
- **Trunk lean is repeatable enough** to judge a single rep.
- **Spacing, back-knee height, knee angles and knee-over-toe are repeatable most of the time**, but about one bottom in
  ten jumps by more than a typical difference between people. A per-rep judgement would need several frames or several
  reps.
- **The owner's correct and wrong clips** (medians of 7–8 lunges):
  - spacing 1.11 vs 1.03 torso;
  - back-knee height −0.03 vs 0.13 torso;
  - front knee 66° vs 75°.
  
  These differences are about the size of the worst-10 % noise. So the camera cannot yet tell those two clips apart rep
  by rep. Their medians do differ in back-knee height.
- **Not measurable from the side view:** knee falling inward, the pelvis dropping sideways, and the hidden foot's
  rotation. These need a front view.
- **No threshold has been set.** The physio would define the limits. This table says how finely the camera can resolve
  them.

## 3. Joint-angle accuracy against an independent reference

**Nothing measured so far is a reference.** The pose model's own consistency (above) is not accuracy.

**Reference options:**

| Reference | What it validates | Owner effort | Status |
|---|---|---|---|
| A person marks hip-knee-ankle (and hip-shoulder-wrist) by hand on recorded frames | the 2D angle the app uses, against human marking (typically ±2–4°) | about 10 minutes, 40 pictures, on the laptop | **ready** (`bench/camera/angle-reference/`) |
| A physio's goniometer at held positions while the phone records | clinical accuracy | a physio session | needs the physio |

**The marking tool:**
- `make-frames.ts` picked 201 frames (lunge bottoms and shoulder-flexion tops, library and owner clips) into
  `data/angle-ref-2026-12-26/`, outside git, and a mixed sample of 40 to mark;
- `annotate.html` runs on the laptop and never shows the model's points or numbers;
- `compare.ts` reports bias, mean error and 95 % limits of agreement, for the app's 2D angle and the model's 3D angle;
- with two markers it also reports the markers' own spread;
- checked with marks placed on the model's own points: 0.0° error, as expected.

**Seen while checking the tool:** the model's 3D knee angle differs from its picture angle by up to about ±30° (limits
−25 to +34°) at lunge bottoms. Which of the two is closer to the truth is exactly what the marking will show.

## Phone check of the "seen" line, 27 Dec 2026 (PHYSICAL, real app, build 728c60a)

**Request:** the owner was asked to do a few movements halfway, then a few full ones, in lunges and calf raises.

**Lunges:** 11 movements, all counted. Depth was 111–157 % of the draft target.

**Calf raises:**
- 5 counted (2 with a bent knee noted), at 118–141 % of the draft target;
- 1 reached 164 % but was held for 399 ms against the 400 ms needed, so it did not count (partial, not held);
- **Corrected 27 Dec:** first written as 108–133 % and 140 %, held 0.35 s. Those came from the offline replay, which did
  not keep the raw points the phone uses for the peak. The values above are the phone's own; the replay now matches
  them (see the movement-intelligence audit, section 8).
- 1 not confirmed: knee bent, with an implausible reading;
- replay matches live: 5 counted.

**What it shows:**
1. **The halfway movements were not detected as short.** Every movement went past the draft range targets, so there was
   nothing short of range for the line to report. The draft targets for forward lunge and calf raise are easy to reach;
   setting them is the physio's decision (no threshold changed here).
2. **Wording fault found and fixed.** The too-quick raise would have shown "6 seen · not full range yet", although the
   range was reached.
   - A partial attempt that reached the range but was not held now shows "6 seen · hold the top a little longer".
   - This is the app's existing tip, in English and Hindi.
   - Tested in `seen-line.test.ts`.
3. The end-card line correctly stays hidden here: no short movement fell below the target.

**Not yet seen on screen:** the "not full range yet" wording, which needs a movement short of the target. With these
draft targets, the owner's halfway lunges and raises are not short.
