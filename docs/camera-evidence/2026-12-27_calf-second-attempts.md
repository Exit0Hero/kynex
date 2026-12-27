# Calf raises: second attempts, camera movement and raise-vs-step evidence (27 Dec 2026, evening)

Owner's follow-up instruction, items 1–5. No clinical figure changed (hold 400 ms, target 3.5 cm). Every new switch is
off. Private recordings stayed on the laptop.

## 1. Hold timing: attempt 2 FAILED; both attempts used

**Details:** `bench/results/2026-12-27-hold-timing/RESULT-attempt2.md`, with criteria pushed before measuring (`fb15c5b`).

**What was tried:** timestamp-aware smoothing, unsmoothed threshold crossings, and a frame-rate-independent version that
joins dips under 150 ms.
- **Best candidate on held-out data (27 Dec morning):** within ±10 ms at every frame rate, against −7 to −69 ms now.
- **Selection set:** still −46 to −68 ms at 10–15 fps, so it fails the frozen ±25 ms.

**The reference:** every figure is against the same landmarks interpolated to 240 fps. That is an estimate of the
movement path's hold, not independently recorded ground truth. No real-world hold accuracy is claimed.

**What was learned:**
1. **Split holds.** A hold that dips briefly under the line is split, and low frame rates skip the dip.
2. **The resting level (the larger cause at 10–15 fps).** The step that lowers the calf raise's resting level to the real
   standing level did not fire at 10–15 fps in simulation (it needs 600 ms of steady standing, and the stretches were
   450–530 ms). So every reading was 5–10 points lower and every hold about 50 ms shorter.

**Practical:** at the phone's usual 20 fps, holds of about 400–500 ms sit inside the measurement error. Whether the
requirement should allow for that is the physio's call.

## 2. The 11–18 % underestimate: explained; both fix attempts failed

**Breakdown:** `bench/camera/audit/calf-gap.ts`. Counted raises on four phone sessions; tier RECORDED VIDEO, no
independent height measurement.

| Session | Engine vs standing-level reading | Resting level set too high | Peak smoothing | Scale change while rising |
|---|---|---|---|---|
| 26 Dec 18-01 | −14.5 % | −11.9 % | −2.0 % | −1.0 % |
| 26 Dec 19-54 | −14.6 % | −13.9 % | +1.0 % | −1.8 % |
| 27 Dec 08-04 | −7.5 % | −4.8 % | −0.4 % | −2.4 % |
| 24 Dec (background worker) | −15.2 % | −1.6 % | −15.1 % | +1.5 % |

**Cause:** the reference sits 0.3–1.4 cm above the real standing level before each raise (median about 0.55 cm).
- It is set at the start and only moved down when standing is at least 1.5 cm lower for 600 ms.
- So smaller offsets stay for the whole session.
- The 24 Dec session, run on the background worker (since switched off), lost its height in peak smoothing instead.

**Attempt 1 (`restFloorBelowCm` 0.3) FAILED:**
- **Readings fixed:** the gap became +2.0 / 0.0 / +2.2 % in three sessions.
- **But counts broke:** the owner-confirmed 26 Dec session went from 15 to 12. The downward-only reference ratcheted to the
  lowest standing moment, ordinary standing then read 0.5–0.8 cm, and the raises after 46 s merged.

**Attempt 2 (`repLocalReference`) FAILED:**
- **No effect:** its guard needed the second before each raise to be steady. That second still includes the previous raise
  coming down (2.7–3.4 cm range), so it never applied.
- **Next design, not tried:** a third attempt (steadiest stretch only) needs the owner's approval.

### Shin-relative and calibration [offline only, nothing changed in the app]

Same raises in three recordings:

| Recording | Engine cm | Upper-body scale, from standing | Model's 3D shin length | cm scaled by 3D shin | Rise as % of shin |
|---|---|---|---|---|---|
| own-ex-2 (video) | 5.8 | 6.5 | 37.7 cm | 6.5 | 17.2 % |
| Phone 26 Dec | 4.7 | 5.7 | 37.2 cm | 5.9 | 16.4 % |
| Phone 27 Dec | 4.4 | 5.2 | 38.4 cm | 6.8 | 17.7 % |

**Findings:**
- **The scale the app uses today** (upper-body length) implies a shin of 32–38 cm for the same leg.
- **The model's own 3D shin estimate** stays within 37.2–38.4 cm (3 %).
- **Scaling by that shin keeps centimetres,** and is more consistent than today (spread about 14 % vs 27 %).
- **Rise as a share of the shin** is the most consistent (8 %) but changes the unit of the target: the physio's decision.
- **Open:** whether 37–38 cm is the owner's real shin length needs a tape measure (PHYSICAL, 30 seconds).

## 3. Camera movement

**Phone motion sensor [SOURCE]:**
- The app already receives the phone's acceleration 60 times a second for the level check (`use-level.ts`, `devicemotion`).
- Lowering or sliding a phone on a stand gives an acceleration jolt that the current check (turning more than 20° for
  1.5 s, `level.ts` MoveWatch) ignores.
- Reading it costs nothing extra and needs no new permission.
- **Not testable offline:** the diagnostic files do not record raw acceleration. Needs a phone test.

**Picture background [SIMULATED on real recordings]:**
- **Tool:** `bench/camera/audit/camera-motion.ts`.
- **Method:** estimates how far the background moved, with the person masked out along the skeleton's limbs, on a
  96 × 176 grey picture. Camera moves were added by sliding the crop window over the real frames.
- **Caveat:** that is a pure shift. A real phone move also adds blur, a slight turn and exposure change.

| Recording | Camera still: 95th percentile / maximum shift | Added move 4 % → estimated | 1.5 % → | 1 % → | Laptop cost per frame |
|---|---|---|---|---|---|
| own-ex-2 calf | 0.11 / 0.15 px | 7.0 → 7.02 | 2.6 → 3.00 | 1.8 → 1.96 | 4.9 ms |
| own-ex-3 calf | 0.10 / 0.20 px | 7.0 → 6.97 | 2.6 → 2.98 | 1.8 → 2.00 | 4.7 ms |
| own-ex-1 lunge | 0.22 / 0.62 px | 7.0 → 7.04 | 2.6 → 2.98 | 1.8 → 2.05 | 3.4 ms |
| own-ex-9 lunge | 0.70 / 6.88 px (one frame) | 7.0 → 7.03 | 2.6 → 3.05 | 1.8 → 1.89 | 2.1 ms |
| own-ex-4/5/6 shoulders | ≤ 0.41 / ≤ 0.77 px | about 7.0 | about 2.7–3.0 | about 1.7–2.0 | 2.4–3.0 ms |
| own-ex-7/8 chin-tuck close-ups | fails (8 / 10 px) | – | – | – | – |

**Findings:**
- **On full-body recordings,** the person's own movement never looks like more than 0.2–0.7 px of camera movement, apart
  from one frame. A 1 % camera move reads about 2 px.
- **The method needs background in view.** Close-ups that fill the picture fail.
- **Cost:** 2–5 ms per frame on this laptop with the simple search. On a phone it is likely several times that, and copying
  the frame out of the camera adds about 1–3 ms (not measured).
  - Checking 5 times a second instead of every frame is enough for moves that last over half a second.
  - That budget is unmeasured on a phone.

**Recommendation:**
1. Motion sensor first (free).
2. Picture background as the second signal, if the phone test shows the sensor misses slow slides.
3. Neither is built into the app yet.

## 4. Calf raise vs step, lunge, whole-foot lift [RECORDED VIDEO, owner's recordings and library]

**Tool:** `bench/camera/audit/calf-features.ts`.
- **Positives:** 40 counted raises (four phone sessions and own-ex-2).
- **Negatives:** 23 movements in non-calf recordings that reached an attempt under the calf rule (library lunges and
  shoulder raises, owner's lunges).
- **Gap:** the library calf clips gave no usable raises.

| Evidence | Raises (5th–95th percentile) | Non-raises (5th–95th) | Separates? |
|---|---|---|---|
| Largest sideways ankle movement, / shin | 0.08–0.18 | 0.25–5.06 | **yes** (one raise at 0.53, where the foot shifted) |
| Start-to-end ankle movement, / shin | 0.00–0.18 | 0.03–5.31 | partly |
| Hip rise / ankle rise | 0.85–1.82 | −4.33–2.16 | partly (catches lunges: hips drop) |
| Far-side ankle rise / near-side (both seen, 20 raises) | 0.30–1.16 | −1.19–0.60 | partly |
| Heel-to-toe tilt change, degrees | 23.7–43.3 | 7.0–79.2 | for a straight-up foot lift only |
| Toe rise / ankle rise | −0.11–0.42 | −0.37–0.72 | weakly |

**Rule tried on the same data:**
- **Rule:** ankle moves ≤ 0.25 shin sideways, hips rise ≥ half the ankle rise, foot tilts ≥ 12° when seen.
- **Result:** keeps 39 of 40 raises and rejects 23 of 23 non-raises.
- **Caveat:** the limits were chosen on this data, so this is not validation. The rule is frozen now
  (`bench/results/2026-12-27-calf-discrimination/CRITERIA.md`) and will be judged on the owner's coming test.
- **Gaps:**
  - none of the existing recordings contains a whole-foot lift or a deliberate near-foot step;
  - the rule cannot catch a lowered camera (hips and ankles rise together), which is item 3's job.

## 5. Regression summary

| Candidate | Status | False counts | Missed counts | Timing / measurement | Cost per frame |
|---|---|---|---|---|---|
| Hold interpolation (hold attempt 1) | failed, off | none added | none; 1 raise at 399 ms would count | error smaller everywhere, still −51 to −66 ms at 10–15 fps | ≤ 0.02 ms |
| Hold from unsmoothed crossings, dips joined (hold attempt 2) | failed at selection, not built | – | – | held-out within ±10 ms; selection −46 to −68 ms at 10–15 fps | once per rep |
| Lower reference threshold (reference attempt 1) | failed, off | – | **3 lost** on the confirmed session (raises merged) | gap within ±2.2 % in 3 of 4 sessions | ≤ 0.02 ms |
| Reference from the rest before each raise (reference attempt 2) | failed, off | none | none | no effect | ≤ 0.02 ms |
| Background shift (camera) | offline prototype | – | – | 1 % camera moves seen; close-ups fail | 2–5 ms laptop |
| Raise-vs-step rule | frozen, awaiting held-out test | 0 of 23 on its own data | 1 of 40 on its own data | – | once per rep |

`pnpm check` passes. Phone counts are unchanged with every switch off.

## Still needed
- **From the owner:**
  - the calf test with the extra checks listed in the discrimination criteria;
  - a tape-measured shin length (knee crease to ankle bone);
  - finishing the 40-picture marking.
- **From the physio:**
  - hold allowance;
  - cm vs share of the shin.
- **From the owner, for item 2:** a decision on a third attempt for the calf reference.
