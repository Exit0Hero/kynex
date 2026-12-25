# Clothing-colour identity signal: conditions, method and frozen criteria (25 Dec 2026)

Owner approval (25 Dec 2026, conditional). The owner allowed investigating temporary, on-device clothing-colour
descriptors provided that:
1. no images or appearance descriptors are uploaded;
2. nothing persists after the exercise session;
3. no facial recognition or biometric identity database is introduced;
4. appearance is only a supplementary confidence signal, never the sole identity decision;
5. privacy and clinical safety are documented before deployment.

## What the signal would be

- **What is computed:** a 16-number colour summary of the followed person's top (inside the shoulders-to-hips area,
  shrunk inwards) and of the thighs.
  - 12 hue bins weighted by saturation, plus 4 brightness bins for black, grey and white clothing.
  - Computed on the phone from the frame already in memory.
  - Kept only in the tracker's memory for the current exercise, and thrown away when it ends.
- **No face pixels:** the face is never sampled. The summary cannot recreate an image or identify a person between
  sessions.
- **How it would be used:** only to add or remove confidence when SubjectContinuity is already unsure (two people
  close together, or someone leaving and coming back).
  - It can never switch the followed person on its own.
  - When the two people's colours are similar, the signal says "no information" and has no effect.

## Method of this investigation (RECORDED VIDEO, offline, laptop only)

- **Page:** `bench/camera/appearance/appearance-bench.html`, served by the bench server.
  - The public clips are fed in as a fake camera; MediaPipe Full runs in two-person mode.
  - Summaries are written only to the laptop's scratch folder and deleted after analysis. Nothing is uploaded.
- **Clips:**

  | Clip | Content |
  |---|---|
  | dr-squat-2 | a second person walks in |
  | dr-squat-3 | two people squat side by side |
  | built composite | the same person mirrored: identical clothing, the worst case |

- **Position-certain frames:** two people found and more than one torso width apart, so identity is certain from
  position. Each person is then labelled by position, left or right.

## Frozen criteria (set before any summary was computed)

The signal is worth designing as a supplementary input when all of these hold:
- **CC-1 Separation:** on position-certain frames of each real two-person clip, the colour distance between the two
  people is larger than the same person's distance to their own summary from 1 s earlier in ≥ 95 % of frames.
- **CC-2 Stable through movement:** the same person's distance from standing to the bottom of a squat stays below
  the between-person distance in ≥ 95 % of their squat-bottom frames.
- **CC-3 Abstains when it cannot tell:** on the identical-clothing composite, a fixed "similar" threshold, set on
  CC-1's within-person distances (their 95th percentile), marks ≥ 90 % of frames "no information".
- **CC-4 Cost:** computing both summaries takes ≤ 1.5 ms per frame on the laptop (measured in the page).

**If CC-1 to CC-4 pass:** a separate frozen design for how SubjectContinuity uses the signal is written, and the
privacy and clinical-safety notes go to the owner before any code reaches the app. All of it sits behind a switch
that is off.

**If CC-1 or CC-2 fails:** the signal is closed.

**Known limit:** two real clips is a small test. The owner's 22 recordings, with known clothing, are the real test.

---

## Results, attempt 1 (RECORDED VIDEO, laptop; scripts `bench/camera/appearance/`)

Summaries were kept in the laptop's scratch folder only and deleted after analysis.

| Clip | Frames | Position-certain two-person frames | Result |
|---|---|---|---|
| dr-squat-2 (second person walks in) | 359 | 231 | **CC-1: 98.5 %** (206 frames with a 1 s comparison). Same person over 1 s: median distance 0.14, 95th percentile 0.29. Between people: median 0.40, 5th percentile 0.30. |
| dr-squat-3 (two people side by side) | 111 | **0**: MediaPipe found only one person in every frame | not measurable |
| identical-clothing composite | 302 | 302 | **CC-3: 100 % "no information"** (between-person median 0.04, under the 0.29 threshold) |

| Criterion | Result |
|---|---|
| CC-1 separation ≥ 95 % | **pass on one clip** (98.5 %); the second real clip had no two-person frames |
| CC-2 stable through squats ≥ 95 % | **not measurable**: neither clip has two people while someone squats (in dr-squat-2 they stand and talk) |
| CC-3 abstains on identical clothing ≥ 90 % | **pass** (100 %) |
| CC-4 cost ≤ 1.5 ms | **fail**: median 1.8 ms on a 254 × 480 frame, 4.1–5.0 ms on 854 × 480 and 720 × 640. Most of the time is copying the whole frame out of the video. |

**Decision: attempt 1 does not pass.** CC-4 failed and CC-2 could not be measured, so the signal is not designed and
nothing goes near the app.

**What would justify attempt 2:**
- **For CC-4:** copy only the two people's boxes, and refresh the summary a few times a second rather than every
  frame. This is materially different from attempt 1. Identity changes over seconds, so a few refreshes a second is
  enough.
- **For CC-2:** this needs the owner's 22 two-person recordings, which have two people while the patient exercises.
  Attempt 2 waits for them.

**Notes:**
- **On dr-squat-3, MediaPipe saw one person where there were two** (also found in the detector work). A colour
  signal cannot help when the second person is never detected. The person detector addresses that first.
- **Privacy:** the summary is 32 numbers of colour proportions. It holds no image, face or shape, and cannot
  recognise a person on another day. The design document will set this out for the owner before any app use.

## Lower-cost sampling options for attempt 2 (design notes, 25 Dec 2026; no reliability conclusion before the recordings)

Attempt 1 cost 1.8–5.0 ms per frame (CC-4 failed) because it read the whole torso and legs from the full camera
picture on every frame. Ways to cut that, cheapest first. Every option keeps the privacy rules: colours stay in
memory for the session only, nothing is uploaded or saved, and there is no face, no identity database, and colour is
never the sole identity decision.

| Option | Idea | Expected cost |
|---|---|---|
| A. Reuse the detector's picture | read colours from the 320×320 picture already made for NanoDet, inside the worker, off the main thread | ≈ 0 ms on the main thread |
| B. Few points, not regions | sample a 5×5 grid of single pixels in the torso and thigh boxes instead of every pixel | < 0.1 ms |
| C. Sample only when needed | refresh at 2–3 per second while one person is in view, and on every frame only while a second person is in view or the identity guard is re-checking | 10× fewer reads |
| D. Coarse colour | 8×8×8 colour bins, compared by histogram distance | negligible |

- **Proposed attempt 2:** A + B + C, frozen against the same CC-1 to CC-4 marks.
- **Not before the owner's two-person recordings exist.** They give the clothing contrasts (similar vs different
  clothes, lighting changes) that one composite clip cannot.
- **Main risk to test:** similar clothing. Colour then adds nothing, and must not lower the guard's confidence in the
  real patient.
