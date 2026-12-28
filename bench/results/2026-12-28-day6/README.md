# Day 6 report: device and environment robustness (28 Dec 2026)

Criteria frozen first: `CRITERIA.md` (26ffb7b). No engine code changed for Day 6.

## Device and environment matrix
| Condition | Evidence | Result |
|---|---|---|
| Camera distance (person 0.4x to 1.2x the usual size) | SYNTHETIC | Counts 6/6 from 0.4x to 1.0x for all 6 exercises. At 1.2x the squat, side bend and back extension stop (feet leave the picture; the placement check refuses, as designed). A real model loses accuracy on a small far-away person; that is not simulated. |
| Low light (proxy: noisier, less confident landmarks) | SYNTHETIC proxy | 6/6 everywhere up to noise 0.015 and confidence 0.55. **Real low light is not tested:** the real failure (the model losing the person) cannot be simulated; real dim-room recordings are needed. |
| Supported angles | SYNTHETIC (Day 2, Day 4) | View gate up to 55 deg front / from 35 deg side. Picture-plane measures read about 60 % at the gate edge (`docs/CAMERA_VIEW_SENSITIVITY.md`); a front squat judged side-on now has a fix (D-FORM-2, off). |
| Fast and slow movement (0.8-6 s per movement) | SYNTHETIC | 6/6 from 1.2 to 6 s for all; at 0.8 s back extension counts 0 (too quick for its minimum rep time); squat counts at 0.8 s. |
| Frame rates 10-60 fps | SYNTHETIC | 6/6 for all 6 exercises at 10, 15, 20, 24, 30 and 60 fps (clean landmarks). With simulated left/right swaps, 15 and 24 fps are the weak rates (H13; fix built, off). |
| Phone (Adreno 740, Chrome) | PHYSICAL, QUOTED (25 Dec) | One-person mode: model 32.6-32.9 ms per frame, 19.1-19.4 results/s, capture-to-result about 40 ms, still jitter 7x lower than two-person mode. The camera/browser caps results at about 19-20/s. Two-person: 55.8 ms, 16.7/s. 6-minute heat run: no slow-down. |
| Laptop | SYNTHETIC host timing | Tracker about 0.01-0.02 ms per frame; left/right restore about 0.002 ms. Laptop camera model timing not re-measured today. |
| Prolonged sessions | SYNTHETIC (Day 5) | 30 min, 200/200 reps, 19 losses, flat time and memory. Phone: 6 min sustained only (QUOTED); no 30-minute phone run. |
| Battery, phone memory, phone heat over 30 min | not measured | Needs the owner's phone. |

**E1 pass:** no cell (120) invents a rep. **E3 pass:** with default switches, the synthetic patient row (precision
100 %, recall 98.8 %, 0 false reps, 173 boundary partials missed, peak error 1.7/7.5 deg), the 65 clips (28/36 exact,
error 24, 0 false reps on negatives) and the gap, form and occlusion sweeps are identical to Days 3-5.

## Not done
Real low-light, distance and phone-battery recordings; a 30-minute phone run; a second phone model (only one phone
has been measured).

## WhatsApp summary
> Day 6 (devices and environment): In simulation the camera never invented a rep under any distance, lighting,
> speed or frame-rate setting (120 conditions). It stops counting, rather than guessing, when the person is too close
> for their feet to fit, or a back extension is done in under a second. Every earlier result re-ran identically, so
> nothing changed for patients. Phone numbers are from our 25 Dec tests on your phone (one-person mode: about 33 ms
> per frame, 19 results a second). Real dim-room, distance and battery tests still need your phone. Tomorrow: final
> validation and the full assessment.
