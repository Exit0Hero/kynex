# Identity safety: next research milestone (plan, 29 Dec 2026)

**Objective (owner, 29 Dec):** every clinically relevant measurement (a counted rep, a range-of-motion value, a form
fault) must belong to the correct patient. Detecting extra people is only a means to that end.

**Boundaries:** research only. The validated patient engine and the patient switch bundle are not changed. No third
person detector is introduced. Each candidate gets frozen criteria before it is built, at most two attempts, bench-only
code until it passes, and an off-by-default switch if it ever reaches the app.

## 1. What has been tried, and the common failure
| Candidate (date) | Signal | Safety on composites | Single-person clips | Status |
|---|---|---|---|---|
| Hardened recovery, HR (25 Dec) | continuity latch | partial | too many changes | closed after 2 |
| Identity lock, IL (25 Dec) | temporal association in two-person mode | 248 → 1 wrong frames (pass) | paused too often (fail) | closed after 2 |
| Pose-aware identity, PI (25 Dec) | pose similarity | - | count accuracy fell (fail) | closed after 1 |
| Detector hold, NanoDet (28 Dec) | person boxes near the patient | 196 → 21 (fail, limit 19) | 2 clips lose reps (fail) | closed after 2 |
| Detector hold, EfficientDet (29 Dec) | same, other detector | 196 → 22 (fail) | 9 clips pause wrongly; 23/36, error 47 (fail) | failed |
| Scheduled / triggered detection (29 Dec) | when the detector runs | 28-122 (fail) | - | failed |

**Common failure:** every signal that reacts to a real second person also reacts to something in single-person clips
(mirrors, background figures, loose clothing, detector noise). Each was tuned on pasted composites, because **no real
two-person recording exists**. Today's breakdown of the 22 frames that got past the detector hold: 10 because the
second person wasn't detected yet (merged box, 3-frame delay), 12 because the patient's box sat inside the other
person's box after the pose model had already moved to them.

## 2. Change of approach
1. **Judge at the level of measurements, not frames.** The metric becomes: counted reps, ROM peaks and faults that
   contain any wrong-person frame. A few wrong frames *between* reps do no clinical harm; one inside a rep does.
2. **Commit a measurement only after its whole span is verified.** A rep is shown and stored only when identity
   confidence stayed high from its start to its end. If not, the rep is quietly discarded and the patient is asked to
   continue. This tolerates a slow signal (a detector or a tracker that needs a second), because it can act after
   the fact without ever showing a wrong number.
3. **Use signals the patient's own body provides, per session only.** No face recognition, nothing stored after the
   session (owner constraint on biometric storage).

## 3. Approaches to investigate (each offline first, on existing data)
| Approach | Idea | Cost on phone | Main risk | First measurement |
|---|---|---|---|---|
| Temporal patient identity association | Keep one patient track: torso position, velocity and scale; a frame that jumps implausibly is not the patient | negligible | same as IL in one-person mode (one candidate only) | jump size at takeover vs largest jump in single-person clips |
| Multi-object tracking | Associate several candidates over time (ByteTrack-style) | needs two-person model (about 56 vs 33 ms per frame, PHONE) | gives up one-person mode's gains | only as a periodic check, cost measured first |
| Pose-based identity continuity | Session body signature: bone-length ratios from world landmarks (thigh/shin, upper arm/forearm, shoulder/hip width) | negligible | landmark noise; similar-sized people | ratio change at takeover vs normal variation |
| Patient-specific spatial tracking | The patient's start position defines a zone; measurements need the body inside it, moving continuously | negligible | patients who step during an exercise | zone exits in the 65 real clips |
| Conservative identity-confidence gating | Combine the above into one confidence; measure only above a fixed level | negligible | over-suspension | trade-off curve, frozen before held-out data |
| Safe suspension and explicit reacquisition | When confidence drops: stop counting, say why, resume only after the patient returns to the start position (re-placement already exists) | none | patient frustration | suspension count per real session |

Patient-facing prompts during a suspension need mobile and PC mockups (D-055) and a recorded Fola line before any build.

## 4. Data needed (blocking validation)
- **Real two-person recordings**, protocol `docs/TWO-PERSON-RECORDING-PROTOCOL-2026-12-25.md`: walk-through behind and in
  front, a helper beside, swap on the spot, mirror, TV with a person on screen. Some kept back as a locked held-out set.
- The 65 single-person clips stay the over-suspension test; composites stay development-only.

## 5. Step 1 result (29 Dec, `bench/results/2026-12-29-identity-signals/`)
In one-person mode no signal from the patient's own skeleton separates a takeover from normal movement: takeovers are
*smoother* than ordinary frame-to-frame motion (torso jump median 0.018 vs single-person 99.9th percentile 0.131), and
bone-length ratios are too noisy (38 % of ordinary frames exceed the level a takeover reaches). So temporal
association, pose-based continuity and spatial tracking need a second source of observation. Choosing which one
(periodic two-person model, a detector, an appearance cue) is a cost/safety/privacy decision for the owner.

## 6. Proposed order
1. Offline signal study (no app change): for jump size, bone-ratio change and zone exit, compare takeover moments in
   the composites with the largest values in the 65 single-person clips. A signal is worth building only if the two
   don't overlap.
2. Freeze criteria for the best one or two signals with measurement-level span commit (section 2).
3. Validate on real two-person recordings once they exist.

> **Correction, 2 Jan 2027** (`bench/results/2027-01-01-extraction-integrity/AUDIT.md`): the EfficientDet hold row: 3 clips pause wrongly, not 9; 26/36, error 38, not 23/36, error 47. Still failed.
