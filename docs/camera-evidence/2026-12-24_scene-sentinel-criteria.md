# Scene sentinel: one-person inference while the rest of the picture is still (frozen 24 Dec 2026)

Authorised by the owner on 24 Dec 2026 ("Implement lightweight person detection … resolve the previous adaptive inference
failures using a genuinely different architecture rather than merely altering verification intervals"). This is a new
item with its own two attempts. It is **not** a third attempt of adaptive person inference, and this file says how it
differs. Criteria are frozen before any code is run.

## Why two-person mode is expensive (SOURCE)

`pose_landmarker_full.task` is two models: `pose_detector.tflite` (2.9 MB) and `pose_landmarks_detector.tflite`
(6.4 MB). When it is asked for up to 2 people but tracks only 1, MediaPipe runs the detector again on every frame
looking for the second. That is the measured +69 % (phone: 55.5 / 61.2 ms with two-person mode against 32.9 / 36.1 ms
with one-person mode, 14 Dec, D2). So the "person detector" already exists. The cost is running it on every frame.

## Design

- **One-person mode** (numPoses 1) only while all of these hold:
  - the patient was established by two-person mode for at least 2 s with exactly one candidate;
  - the identity guard has no doubt (`needsVerification` false);
  - the **scene sentinel** reports no movement outside the patient's region.
- **Scene sentinel:** a 72 × 64 greyscale copy of each frame is compared with the previous one, outside the patient's
  last region (body box plus a 25 % margin).
  - It triggers if more than a fixed share of those outside pixels change by more than a fixed step (constants frozen
    below).
  - A trigger sends the same frame to two-person mode, and two-person mode stays on until 2 s of one candidate with no
    movement outside.
  - Camera shake or a lighting change moves the whole picture, so it also triggers.
- **Backstop:** a two-person frame at least every 3 s regardless.
- **Anything else** (patient lost, guard doubt, reacquisition) is two-person mode, as today.

Constants, frozen: pixel step 14 / 255; trigger share 0.4 % of outside pixels; margin 25 %; quiet time 2 s;
backstop 3 s.

## How it differs from the failed attempts

| | Adaptive 14 Dec / 24 Dec (failed) | Scene sentinel |
|---|---|---|
| What decides when to look for a second person | A timer, and on 24 Dec the patient's own picture shape | Image evidence **outside** the patient: anything moving there |
| Overlap / crossing / mirror | Kept one-person mode until the timer or shape gate fired, so it lost the patient (86 vs 94–98 % available) and a mirror rep | Any movement outside triggers at once, so it behaves exactly like today's two-person mode |
| Saving comes from | Skipping checks on a timer | Only frames where the rest of the room is still |

## Test

- **RECORDED VIDEO (composites):** the 24 Dec composite scenarios (alone, background, crossing, substitution, larger,
  overlap, disappear, reflection) are rebuilt with the 72 × 64 frame copies saved, then replayed through the app's
  chain (`adaptive-replay.ts`) against shipped two-person mode (V = 0).
- **RECORDED VIDEO (real noise):** the sentinel runs on the library clips and owner recordings, with the patient region
  from cached poses. Result: the share of frames that would run one-person.

## Frozen acceptance (all required)

- **SN-1** Zero wrong-person frames in every scenario.
- **SN-2** Availability in every scenario at least shipped minus 2 points.
- **SN-3** Full reps equal to shipped in every scenario, including reflection.
- **SN-4** After a newcomer enters (background, crossing, larger, overlap, substitution): two-person mode within 200 ms
  (3 frames at 15 fps).
- **SN-5** Estimated phone model time (31 / 54 ms constants, as before) at least 25 % lower than shipped on the alone
  scenario, and on the median real single-person recording.
- **SN-6** Sentinel cost under 1 ms a frame (laptop CPU; phone later).
- **SN-7** Before any default: a phone measurement. Until then it stays behind a test switch.

## Attempt 1 result (25 Dec 2026): FAILS SN-5

- **SN-6 pass:** 0.014 ms a frame median, 0.079 ms p99 (laptop CPU).
- **SN-5 fail, real recordings (101 clips):** one-person mode on 16 % of frames at the median (p25 0 %, p75 69 %).
  Estimated phone model time 50.4 ms against 54, only 6.6 % lower. Owner recordings: 0–26 %.
- **Composites (pairing A, KE 60):** the sentinel never left two-person mode, even alone. So wrong-person frames,
  availability and reps are identical to shipped in every scenario (SN-1 to SN-4 trivially as shipped). SN-5 fails.
- **Why (diagnosis):**
  1. The patient's own movement leaks outside their last-frame box. While squatting the box top moves down 0.25 of
     the picture, and the pixels the head just left count as movement outside (0.5–2 % of outside pixels on the alone
     composite).
  2. Single-frame flicker from compression and shadows resets the 2 s quiet period on clips that are otherwise 90 %+
     still.
  3. Close framing: in 5 of 9 owner recordings the body box plus margin covers over 90 % of the picture. By design the
     sentinel then never claims stillness. This is kept: there is nothing to watch.

**Correction to SN-1, recorded before attempt 2 is run.** Shipped two-person mode itself has wrong-person frames in
the larger (39), overlap (108) and substitution (105) composites. A newcomer pasted over a covered patient is counted
as wrong by construction. So "zero in every scenario" cannot be met by any schedule, including shipped. For both
attempts, SN-1 is read as **no more wrong-person frames than shipped in any scenario, and zero where shipped has zero**.
The literal reading fails for shipped too, and is reported alongside.

## Attempt 2 (frozen 25 Dec 2026, before running)

Two changes. Every constant above is unchanged.
1. The patient's region is the **union of their boxes over the last 1 s** (15 frames at 15 fps), with the same 25 %
   margin. This removes the patient's own movement leaking out of a last-frame box.
2. **Debounce:** movement counts when the share is over 0.4 % on **2 consecutive frames**, or over **5 %** on one
   frame. This keeps a newcomer within SN-4 (200 ms), stops single-frame flicker resetting the quiet time, and still
   reacts at once to a sudden large change.

Same tests and acceptance. If attempt 2 fails, the item closes.

## Attempt 2 result (25 Dec 2026): FAILS, so the item closes

| Check | Result |
|---|---|
| SN-1, corrected reading (no more wrong-person frames than shipped) | Pairing A, substitution, KE 62: **103 vs 102, fail**. Every other scenario equal to shipped. |
| SN-1, literal reading | Fails, as it does for shipped (see correction above) |
| SN-2 availability | Equal to shipped in every scenario: pass |
| SN-3 reps | Equal to shipped in every scenario, including reflection: pass |
| SN-4 two-person within 200 ms of a newcomer | Pairing B, overlap: **1 133 ms, fail**. The newcomer stood inside the patient's margin, where the sentinel does not look. Every other scenario within 67 ms. |
| SN-5 model time at least 25 % lower | Alone: pairing B −33 % (36.1 ms) but **pairing A −0.7 %**. Real recordings: median **−14.4 %** (46.2 ms). Owner recordings 0–42 % one-person. **Fail.** |
| SN-6 cost | 0.014 ms median, 0.108 ms p99: pass |

**Decision:** both attempts are used, so the scene sentinel closes. `scene-sentinel.ts` and its tests stay as the
record. They are not wired into the camera; no switch turns them on.

**What this establishes for future work.** A check that looks only outside the patient's region cannot see a person
stepping in right beside them (overlap). Any future one-person scheme needs a signal from inside that region. That
means the model's own two-person detector, which is exactly the cost being avoided. On this evidence, the 41 % of
model time spent on two-person safety stays. The real speed levers are elsewhere (see the architecture plan).
