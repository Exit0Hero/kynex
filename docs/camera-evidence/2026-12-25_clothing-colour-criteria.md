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
