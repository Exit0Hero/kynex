# H1: detector identity hold, frozen criteria (28 Dec 2026, before code)

**Owner approval (28 Dec, Day 5 review):** investigation and experimental implementation of an additional person
detector. Not for patients until independently validated, including real two-person recordings. Where identity is
uncertain, suspend counting and guide re-acquisition. Keep one-person mode and its gains.

**Licence status (see `LICENCES.md`):** no candidate is clear. Every lightweight detector found is trained on COCO,
whose image rights are a legal grey area; the preferred candidate (MediaPipe Object Detector, EfficientDet-Lite0,
Apache-2.0 weights, same runtime as today) still needs a legal answer before any patient use.

**What is tested here:** the *design*, offline, using the person boxes already recorded on 25 Dec with NanoDet-Plus
(320 px) for the composite clips and for the real single-person clips. The design does not depend on which detector
supplies the boxes; the shipping candidate must be re-run through the same rules before integration.

## Design, attempt 1 (module `artifacts/web/src/lib/identity-hold.ts`, experimental, not wired into the app)
Runs after today's one-person chain (one-person model + SubjectContinuity, replay V = -4). Detector results arrive
3 frames late, as in the hybrid replay.
- **Someone near:** a box with score >= 0.30 that is not the patient (IoU with the patient's picture box < 0.4) and
  intersects the patient's box enlarged by 25 % on each side; or two or more boxes with score >= 0.30 overlapping the
  patient's box (one person in front of the other).
- **Hold:** from the first such result until 1.5 s pass with no one near. Held frames still draw but reach the tracker
  as misses (no reps, angles or cues). On release the existing re-placement readiness is required before counting.
- **No detector result for more than 400 ms:** no decision (frames pass as today); reported.
- Nothing picks, ranks or recognises a person; no face or body profile is stored.
- Patient-facing guidance during a hold (a screen message and a Fola line) is a layout and voice change: it needs
  mockups (D-055) and a recorded clip, and is not part of this attempt.

## Pass rules (V = -5 = V = -4 plus the hold; "today" = V = -4)
- **DH-1:** unit tests: near box -> hold; overlapping boxes -> hold; far background box -> no hold; release after 1.5 s
  with readiness; no detector result -> no hold.
- **DH-2 (safety, composites, all 21 scenarios):** wrong-person frames reaching measurement outside same-spot swaps
  <= 19 (10 % of today's 196); 0 reps involving the wrong person outside swaps; swaps no worse than today.
- **DH-3 (no unnecessary refusal, real clips with recorded boxes):** labelled clips: exact count and total error not
  worse than today, except a lower count on `dr-squat-2` / `dr-squat-3` (a second person is in those clips) where the
  lost reps fall in held frames (owner-approved on 25 Dec as a correct safety refusal); same count as today on >= 97 %
  of the other clips; composites alone / background / reflection: reps equal to today.
- **DH-4 (recovery):** in crossing scenarios, the median time from the other person's last frame to the first measured
  patient frame <= 3 s.
- **DH-5 (cost):** reported, not judged here: the NanoDet laptop and phone figures from 25 Dec; the preferred
  candidate's browser cost on the owner's phone is not yet measured.

At most two attempts. A pass allows: the shipping candidate's re-run, the owner's real two-person recordings (held-out),
phone cost measurement, then a decision. Nothing reaches patients before those and the owner's approval.
