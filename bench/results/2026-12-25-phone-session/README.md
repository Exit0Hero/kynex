# Consolidated phone session: results (25 Dec 2026, owner present)

**Evidence tier:** PHYSICAL, on one phone (8 cores, 8 GB, Adreno 740 GPU, Chrome; camera 960×1280 at 30 fps), in the
owner's room, page served isolated (`ISOLATE=1`).
- **Plan and frozen marks:** `docs/camera-evidence/2026-12-25_phone-session-plan.md`.
- **Raw summaries** (numbers only, no images or landmarks): `C:\Users\kanch\kynex-lab\data\phone-session`, outside
  the repository.

**What ran:**
- three complete rounds of `full2`, `hy1` and `lite2`, with 10 slow squats per part;
- the 6-minute heat run of `full2`.

**`hy4` (4 detector threads) never finished loading.** It hung with no error, even though the page was isolated. The
round in which it hung was restarted without it.

## Speed (median of the three rounds; range in brackets)

| | Today (`full2`) | Hybrid, 1 thread (`hy1`) | Lite (`lite2`) |
|---|---|---|---|
| Model time per frame, median | **53.9 ms** (53.0–55.3) | **28.4 ms** (28.4–29.5), **−47 %** | 47.6 ms (47.5–47.7), −12 % |
| Model time, 95th percentile | 60.9 | 50.8 | 54.4 |
| Results per second | 17.4 (17.1–17.6) | 19.5 (19.2–19.5), **+12 %** | 18.9 |
| Capture-to-result delay, median | **73.5 ms** | **36.0 ms** (−51 %) | 64.3 ms |
| One-person share (hybrid) | — | 76.5 % (58–78) | — |
| Detector time per check / checks per second | — | 108 ms / 6.1 | — |
| Long main-thread stalls per part | 979–1142 | 125–289 | 588–638 |

- **The hybrid halves the model time and the delay, but results per second rose only 12 %.** Something other than
  the model caps the frame rate at about 19–20 per second. The gap between frames stays at about 50 ms even when
  the model takes 28 ms, so the camera or the browser's frame delivery is the next limit.
- **No sign that the detector slows the pose model.** One-person frames took 27.5–28.3 ms with the detector running
  on the processor. An earlier phone test measured 31–33 ms for one-person frames without it (quoted).

## Heat (6-minute sustained run of today's camera)

- **First 30 seconds:** 16.7 results/s, 56.2 ms. **Last 30 seconds:** 16.9 results/s, 55.5 ms.
- **No slow-down** (mark: more than 15 % slower).
- **Limit:** this follows about 18 minutes of earlier parts and covers 6 minutes only. It says nothing about a
  30-minute session.

## Battery

- **87 % → 81 %** over about 24 minutes of camera use, all parts together: roughly **15 % per hour**.
- During the heat run alone: 84 % → 81 % in 6 minutes.
- Chrome reports whole percents only, so individual set-ups **cannot be told apart**.

## Squats (the owner did 10 per part; same simple knee-angle counter for every set-up, not the app's counter)

| Round | `full2` | `hy1` | `lite2` |
|---|---|---|---|
| 1 | 7 | 7 | 5 |
| 2 | 10 | 9 | 9 |
| 3 | 8 | 9 | **0** |
| Total (of 30) | 25 | 25 | 14 |

- **In round 3, Lite lost the person for the whole squat stretch:** 1 of 607 frames delivered.
- **Joint-angle stability (still-standing jitter, torso lengths per frame):**
  - **today's camera:** 0.014–0.017;
  - **hybrid:** about **0.002**;
  - **Lite:** 0.014–0.023.
  - **The hybrid figure is not a like-for-like comparison.** In one-person mode the model tracks rather than
    re-detects, which is steadier. It does not mean the joint angles are more accurate.

## Identity (helper walking behind, then in front, while the owner stands still)

| Round | Swaps (full2 / hy1 / lite2) | Frames off the patient's spot (full2 / hy1 / lite2) |
|---|---|---|
| 1 | 0 / 0 / 0 | 9 / 0 / 0 |
| 2 | 0 / 0 / 0 | 0 / 0 / 1 |
| 3 | 0 / 0 / 1 | 44 / **160** / 4 |

- **MediaPipe's two-person mode almost never reported a second person while the helper walked:** at most 17 frames
  in any part. The detector saw two or more people far more often (48–169 frames per hybrid part). This repeats the
  laptop finding that MediaPipe misses a second person standing near the patient.
- **Round 3, hybrid:** 160 delivered frames were more than a torso length from where the owner stood, against 44 for
  today's camera in the same round. There was no sudden swap.
  - **Possible causes:** the owner moving off the mark; the reference spot being set while the helper was already
    in view; or the hybrid following the helper.
  - **These summary numbers cannot tell which**, and no frames were saved, by design.
- **Owner's account (asked after the run, 25 Dec 2026):** the helper walked in round 3, and the owner stayed on the
  mark. That rules out the owner moving.
  - **The likeliest reading:** while the helper crossed, **both set-ups reported the helper's body as the patient**
    for a while: today's camera in about 44 frames (about 3 s), the hybrid in about 160 (about 8 s).
  - **The hybrid's 160 frames cannot all have come from the walk behind**, where it delivered only 65 frames. Most
    must be from the walk in front, where the helper blocks the camera's view of the patient.
  - **This is a possible identity failure in today's shipped camera too**, not only in the hybrid. It is unconfirmed:
    the reference spot may also have been taken while the helper was already in view (9 two-person frames in the
    hybrid's "come back" stretch).
  - **Next:** the page now splits these counts by stretch. The planned two-person recordings (crossing in front,
    `docs/TWO-PERSON-RECORDING-CHECKLIST.md`) will show frame by frame whether the wrong person was followed.

## Verdict against the frozen marks

- **Hybrid:**
  - **speed mark met:** −47 % model time;
  - **squats equal:** 25 against 25;
  - **swaps equal:** 0;
  - **off-patient mark NOT met in round 3:** 160 against 44.
  - So it does **not** earn further work. It was already closed for shipping (two failed attempts), and the switch
    stays off.
- **Lite:** fails. It is only 12 % faster in two-person mode, counted 14 of 30 squats, and lost the person for a
  whole squat stretch.
- **Today's camera:** steady under 6 minutes of heat, at about 17 results/s with a 74 ms delay on this phone.
- **4 threads:** not usable on this phone as built (it hangs while loading). This adds to the case for not changing
  production headers.
