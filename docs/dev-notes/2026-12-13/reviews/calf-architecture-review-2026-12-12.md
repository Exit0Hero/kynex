# Calf raise movement engine: independent architectural review

Date: 12 Dec 2026. Reviewer: independent architecture review (owner-approved, review only).
Status: REVIEW ONLY. No code was changed and nothing was committed, branched or pushed. The last section is a
recommendation for the owner to decide on. It has not been started.

Scope revision (owner, 12 Dec 2026, during the review):
- Section 2 now analyses eight concerns, in section 2.0. Sections 2.1-2.4 describe the pipeline that would separate
  them.
- Section 5 compares three options, A, B and C, including their mobile-performance cost.
- Section 7 is a PROPOSAL for the next development session. It is not approved criteria.
- The file ends with a "Decision document".
- Still review and proposal only. No code, no commits. No changes to lib/motion, Phase 7 or the frozen benchmarks.

## 0. Scope and method

What I read:
- Engine source at three commits, via `git show` and a temporary detached worktree. I removed the worktree afterwards.
  - Unchanged engine: 7963c00 (same as efcfb21).
  - Attempt 1: bfeba83.
  - Attempt 2: c905544.
  - Files: `lib/motion-experimental/src/tracker.ts`, `heel-lift.ts`, `exercises/lower.ts` (`calfRaise`), `types.ts`
    (`LiftMeasurement`, `LiftMeasurementReading`) and `movement.ts`.
- CAMERA_ROADMAP.md on dev/calf-baseline-2: every calf section from "Calf raise measurement, attempt 1" to the QA of
  attempt 2.
- The frozen test files (row lists): calf-baseline, calf-baseline-a2, calf-baseline-phone and
  calf-baseline-phone-original.
- QA evidence: `D:/dev/backups/phone-2026-12-12/qa-baseline`, `qa-baseline-2` and `a2`.
- The owner's physical test log (12 Dec sections) and `PRESCRIPTION-INTEGRITY.md`.

What I ran:
- The owner's 12 Dec phone recording, replayed the way the frozen phone tests replay it: smoother on every frame,
  tracker only inside the recorded counting windows, app options.
- I replayed it once on each engine: 7963c00, bfeba83 and c905544.
- The script prints outcome summaries and the internal state every 0.5 s in chosen windows. It lives outside every
  repository (`D:/dev/scratch-review/replay.ts`) and prints only summary numbers. None of the recording, or anything
  derived from it, was copied anywhere.
- Section 1.3 and Appendix A quote short summary numbers from these replays.

Not done: I didn't run the frozen test suites again. QA's pass/fail counts are taken from the roadmap and the QA
evidence files.

---

## 1. Diagnosis

### 1.1 How the calf path works today (7963c00, unchanged in shape by both attempts)

The calf raise runs in the shared `ExerciseTracker.update()` (tracker.ts). Each frame goes through these steps in
order. Several of them can `return events` early, which means the rep logic never sees that frame.

1. **Gap check.** If at least `TRACKING_GAP_MS` has passed since the last frame, `abandonAfterGap` calls
   `abandonRep`. That drops the attempt and sets `rearm`.
2. **Placement gate** (`stepPlacement`). Early return.
3. **Visibility gate**, with grace frames. Early return, including a silent skip during the grace period.
4. **View gate** (`stepSideView`, calf only through `def.sideViewMin`). Turning away calls `dropAttempt`, which calls
   `closeRep(force)` and then `abandonRep` (setting `rearm`). Early return while `wrongView`.
5. **Start reading.** A time-boxed, 1.5 s, ankle-only `steadyStart` with a 3 cm tolerance, plus
   `HeelLiftMeasure.calibrate` / `commitCalibration`. Early return.
6. **`stepLift`, then `HeelLiftMeasure.measure()`, in one call.** It does all of the following:
   - picture-scale check;
   - per-side reference lookup;
   - re-anchoring of the reference (`reanchor`, using the previous frame's `m.phase` as `ctx.resting`);
   - the toe-translation correction folded into the value (`riseOf`);
   - shank bound.

   It returns `value`, `knee`, `hip` and, when it re-anchored, `standing`. `standing` makes the tracker end the attempt
   (`endAtStanding`) before `stepReps` sees the frame. A null value for `TRACKING_GAP_MS` calls `dropAttempt`.
7. **`stepReps`.**
   - Progress is `value / target`.
   - Rest buffers and leg-rest buffers are filled only while `p <= exitP`.
   - A rep can start only when `p >= enterP && !rearm`. `legStart` is frozen at the start.
   - Samples, corroboration samples and leg samples are added.
   - The rep closes when `p <= exitP`.
8. **`closeRep`** does six jobs in one function:
   - peak clipping (measurement);
   - minimum duration and partial level (accepting a segment);
   - knee corroboration and `measurementInvalid` (anatomical verification and the 60 deg check);
   - full or partial (target evaluation);
   - classification;
   - writing to `reps`/`uncertain` and emitting the event (recording).
9. **`finish()`** closes holds only. An attempt that is still open is not looked at (in 7963c00).

The six concerns the owner named all exist, but they live in two classes. Their state is shared, and they are put
together by the order of calls inside `update()`, not by explicit interfaces:
- **Movement detection:** progress crossing `enterP`.
- **Temporal segmentation:** `stepReps` phase plus the `closeRep` duration and level gates.
- **Reference management:** `calibrate`/`commitCalibration`, `reanchor`, and the side's first reference inside
  `measure()`.
- **Anatomical verification:** `riseOf` toe rule, shank bound, `measurementInvalid`, corroboration.
- **Target evaluation:** `reachedFull`.
- **Classification and recording:** `closeRep`.

How the calf-specific branches grew in tracker.ts (`this.lift` branches) and in heel-lift.ts (uses of the single
tolerance `enterCm`/`tolCm`):

| Version | `this.lift` branches in tracker.ts | `enterCm`/`tolCm` uses in heel-lift.ts |
|---|---|---|
| 7963c00 (unchanged) | 17 | 12 |
| bfeba83 (attempt 1) | 25 | 21 |
| c905544 (attempt 2) | 32 | 32 |

Each attempt added branches to the same two classes.

### 1.2 Structural causes

**S1. Detection depends on the absolute reference and on the corrected value.**
- A movement exists only if `progressOf(value)` crosses `enterP`. `value` is the ankle's rise against one stored
  standing reference, after the toe rule has been applied (`heel-lift.ts riseOf`).
- So any of these makes a real movement invisible:
  - the reference is missing (no reference for this side yet: `measure()` returns `value: null`);
  - the reference is offset (taken while turning: the heels never "return", so `rearm` never clears);
  - the toe rule cancels the reading (the toe point rose with the ankle);
  - the ankle under-reads (pose model).
- "Never silent" is therefore not a property of the design. It holds only when reference, toe point and ankle point
  are all good.

**S2. Gates work by early return, and every exit re-arms.**
- Placement, visibility, the view rule and the start reading all `return events` before `stepReps`.
- Leaving a gate during an attempt goes through `abandonRep`. That sets `m.rearm = true`, and a new rep can then only
  start after a frame in the rest zone.
- A person who comes back already raised (90.3-92.7 s on the phone) is never seen to start, so nothing is reported.
- The view rule and the tracking gap are wired into segmentation as control flow. They are not annotations on frames.

**S3. The reference is managed inside the per-frame measurement, and the reference also drives segmentation.**
- `HeelLiftMeasure.measure()` re-anchors the reference (`reanchor`) on the same frame it measures.
- It decides "at rest" from the tracker's previous-frame phase (`ctx.resting`).
- The tracker then uses the re-anchor as a segmentation event (`standing`, then `endAtStanding`, which re-expresses
  the past samples).
- In the unchanged engine, criterion C9 ("a rep never spans a standing rest") is implemented this way: an upward
  re-anchor on "foot flat" evidence during an attempt. The foot-flat evidence comes from the toe point.
- Owner rule 4 ("never re-reference during a raise or hold") and C9 are therefore served by one mechanism. When the
  toe point rises with the ankle in a hold, the same code re-anchors onto the hold.
- In 7963c00 this was hidden because the reference was wrong by about 12 cm. Attempt 1 gave it a correct reference,
  and the latent coupling appeared at once: the hold was cut at 119.1 s and re-anchored three times.

**S4. The "independent" anatomical evidence is measured against the reference it is supposed to check.**
- Attempt 1 added a path in `reanchor`, and attempt 2 kept it (heel-lift.ts at c905544, around line 451:
  `if (!ok && ref.hp !== null)`). The path re-references when the knee and hip read "at their standing level".
- "Standing level" means relative to `ref.k` / `ref.hp` of the same reference.
- The path is not gated by `ctx.resting`.
- If the first reference was taken inside a hold (N1), every later hold reads "knee and hip at standing level". The
  path then re-references inside holds.
- Attempt 2's `legsUp` (the knee and hip more than the start level above the reference) has the same flaw the other
  way round. A persistent knee/hip offset against a stale reference keeps an episode open forever (N2, N3).
- Neither signal has its own baseline, so neither is independent evidence.

**S5. Stillness is used as a stand-in for rest.**
- These all take "about 1 s still" as "standing":
  - `stillWindow`, `steady`;
  - `settle`, `settledAnkle`, `drifting` (attempt 1 and 2);
  - `reanchor`.
- A held raise is also still. Attempts 1 and 2 tried to tell them apart by special cases:
  - `cameUp`: the shank-length change against earlier frames;
  - `roseInto`: the last earlier one-second level;
  - `drifting`: a sign test;
  - `stationaryWindow`.
- All four depend on history being present and clean. Sway plus jitter defeats them (N1), and noise-free slow drift
  defeats them the other way (N5).
- The information that actually separates rest from a hold is temporal structure. Movements start from rest and come
  back to it, and holds sit between a rise and a descent. That information belongs to the segmenter, which today runs
  after the reference has already been decided.

**S6. One record path, controlled by flags.**
- `closeRep(m, t, events, force?, keep?)` serves normal closes, view drops, gap drops, re-anchor ends, restarts and
  session end.
- A close only produces a record if `dur >= minRepMs && peakP >= partial`, or, in attempt 2, `keep && force && peakP
  >= enter`. Otherwise it is dropped without a trace:
  - `dropAttempt` without `keep` (view drop, the measurement's null-value drop) is silent for short or shallow
    attempts;
  - `abandonRep` records only via `returnedBeforeGap`, which needs `restAdapt`, and calf has none.
- In attempt 2, `finish()` records an open attempt only if `measurementInvalid(m, false) === null`. A verification
  verdict is used as the gate for whether a record exists at all.
- On the phone the ankle under-reads, so `measurementInvalid` rejects a genuine held raise ("under-read"). That raise
  is then lost at session end (QA, pre-existing class).
- Writing the record and emitting the live event are one step. The finish-time record therefore conflicts with C13
  (events = saved records). That conflict is why attempt 2 made the finish record conditional.

**S7. One number in many roles.**
- The rule's start level, `enterCm` = 0.35 x 3.5 = 1.225 cm, is used as:
  - the rep start level;
  - the still-window tolerance;
  - the re-anchor tolerance;
  - the foot-flat tolerance;
  - the `legsUp` level (attempt 2);
  - the toe-contradiction level (attempt 2);
  - the `roseInto`/`cameUp` levels (attempt 2).
- Attempt 2's sensitivity table varied it in three of those roles at once, and only on the frozen tests. A tolerance
  that is right for "a movement has started" is not automatically right for "the knee is at standing level".
- These are different questions, about different landmarks, with different noise.

**S8. Bilateral side handling mixes a per-tracker state machine with per-side references.**
- `calfRaise` is `laterality: "bilateral"`, so one `SideMachine` follows `nearSide(f)` every frame (`sideFor`).
- `HeelLiftMeasure` keeps references per side.
- When the near side flips during an episode, the value is suddenly measured against another side's reference.
- When the new side has no reference, the value is null. The machine stays in its state but receives no values, so
  nothing happens (97.1-103.9 s on the phone).

**S9. Outcomes are not structured.**
- Everything that is not counted is `classification: "uncertain"` with a free-text `uncertainReason`. That covers:
  - "start not measured";
  - view;
  - gap;
  - toe unsure;
  - under-read;
  - hips not seen;
  - session end.
- There is no field for "a movement was detected", "the target was evaluated", "the target was reached" or "which
  target". "Movement detected" and "target reached" cannot be reported separately, and invariants cannot be asserted
  by structure. Tests match on reason text.
- The rep record does not store the target it was judged against. `finish().thresholds` does, but per session.
- The server saves the original engine's 5 cm (PRESCRIPTION-INTEGRITY.md).

**S10. Order dependence inside `update()`.**
These outcomes depend on the order in which calls happen within one frame:
- `reanchor` runs before `stepReps` and uses the previous frame's phase.
- `endAtStanding` closes a rep before the current frame is stepped.
- `legStart` is frozen from `legRest`, which is filled only while `p <= exitP`, and `p` comes from the reference.
- `corrReference` falls back to "the most upright 20 % of the last 3 s" before three rest frames exist.
- The provisional reference (attempt 2) is consulted by `closeRep` through `this.lift.measured()` to force "start not
  measured".

Each attempt fixed one symptom by adding a branch at a point in this order. Each branch changed the inputs of the
steps after it. This is why a candidate could pass every frozen row and still break new cases: the interactions are
combinatorial, while the frozen rows sample only a few of them.

### 1.3 Failure map

The phone timings come from my replays. Ground truth for the phone cycles is the shoulder-height trace. That trace
comes from the same pose model, so it is not independent (see section 4).

**Unchanged engine (7963c00)**

| Failure | What was seen | Mechanism (file, function) | Structural cause |
|---|---|---|---|
| Starting reference taken while turning and stepping in | `baseline-ready` at 26.2 s. Then one "uncertain" outcome (view) for 26.4-35.8 s with a 17-19 "cm" peak. C2 and C3 had no outcome. | tracker.ts `update`: the time-boxed `steadyStart` on the ankle only, with no view requirement and no anatomical check. After the view drop (`dropAttempt`, then `abandonRep`), `rearm` waits for a rest-zone frame, which the offset reference never gives. | S1, S2, S5 |
| Ankle under-read on tiptoe | Knee and hip rose 6-9 cm, the ankle 1-4 cm. The apparent shank grew from 35 to 40-41 cm. | Pose model (upstream). Downstream: the under-read value drives detection (S1) and the end of a rep (`p <= exitP`). | Not structural, but S1 turns it into early ends and silence |
| Toe-translation rule cancels genuine raises | C2 has no outcome against a correct reference (attempt 1). In attempt 2 the ankle value reads about -4 to +5 cm while the knee and hip read +4 to +10 cm. | heel-lift.ts `riseOf`: when the toe point rose by at least `TOE_TRANSLATION_SHARE` of the ankle's rise, the toe rise is subtracted. | A verification verdict is applied as a change to the value that detection runs on (S1, S9) |
| Raises end early during holds | The 115-124 s hold ended at 119.1 s in attempt 1. | tracker.ts `stepReps` closes on `p <= exitP` from the ankle reading alone. | Segmentation from one unreliable signal (S1) |
| Re-anchored onto elevated holds | Attempt 1: 3 re-anchors after 119.1 s. Attempt 2 under sway: 3-7 inside holds. | heel-lift.ts `reanchor`: foot-flat during an attempt (C9), and the knee/hip path not gated by `resting`. | S3, S4, S5 |

**Attempt 1 (bfeba83)**

| Failure | What was seen | Mechanism (file, function) | Structural cause |
|---|---|---|---|
| 9 s hold cut early, then re-anchored onto it | Rep 115.1-119.1 s. After that the knee and hip read about 0 while still held (the reference had moved onto the hold). | The correct reference from `settle` exposed the base's C9 re-anchor in `reanchor`. Attempt 1 also added the knee/hip re-reference path. | S3, S4 |
| C2 silent | Status "calibrating" over 41-57 s. No outcome for 40.9-47.2 s. | The first measured reference needs `settle`, and the reading is cancelled by the toe rule. | S1, S5 |

**Attempt 2 (c905544)**

| Failure | What was seen | Mechanism (file, function) | Structural cause |
|---|---|---|---|
| N1: reference taken inside a held raise under sway plus jitter (30 fps) | First reference at 6.2 s inside a hold. 3-7 `baseline-update` events in holds. First raise silent. | `settle` accepts a still window. The guards `cameUp`/`roseInto`/`drifting` depend on clean history and fail under jitter. Later holds then pass the knee/hip "standing" test in `reanchor`, which is not gated. | S4, S5 |
| N2: persistent knee/hip offset | 1.5 cm: raises merged or fragmented. 2.5 cm: 0 outcomes in QA's synthetic run (`advc.m.out`). | tracker.ts `stepReps`: the rep closes only if `!(this.lift && m.legsUp)`. `legsUp` is measured against the reference, with no bound in time or size. | S4, S6 (the segmenter is kept open by a verification signal) |
| N3: two phone rises merged | One uncertain outcome for 64.5-72.9 s. Between the rises (about 67-69 s) the knee and hip still read about 4-6 cm, above the 1.225 cm `legsUp` level, so the episode could not close. | Same `legsUp` keep-open. | S4, S7 |
| N4: a rise the base reported is now silent (101.3-103.9 s) | The near side flipped to left at about 98 s. Its first reference needs `settledAnkle`, first met at 104.2 s. Until then `measure()` returns `value: null`. | heel-lift.ts `measure` (first reference for a side). tracker.ts: a null value means nothing reaches `stepReps`. | S1, S8 |
| N5: noise-free slow drift never gets a reference | Every raise is "start not measured". | `drifting` (sign test) refuses any window that moves one way. | S5 (a rule that serves noise suppression and "not settling") |

**Pre-existing silent paths (still present in attempt 2)**

| Failure | What was seen | Mechanism (file, function) | Structural cause |
|---|---|---|---|
| Wrong-view re-arm | 90.3-92.7 s silent: back from the wrong view already raised. `rearm` stayed true until 92.8 s. | `stepSideView`, then `dropAttempt`, then `abandonRep`, which sets `rearm`. `stepReps` needs `p <= exitP` to re-arm. | S2 |
| A side without a reference | 97.1-98.2 and 98.7-100.1 s silent. | Same as N4. | S1, S8 |
| `finish()` loses an attempt still in progress | Unchanged engine: never recorded. Attempt 2: recorded only if `measurementInvalid` is null, so a genuine held raise whose ankle under-reads is lost. | tracker.ts `finish`. | S6 |
| Short or shallow attempts dropped by the view or by a null value | No record. | `dropAttempt` without `keep`, then `closeRep`'s duration and level gate. | S6 |

Summary: no single rule is "the bug". The failures come from four structural facts:
- detection is coupled to the reference and the corrected value;
- rest is inferred from stillness;
- the reference is maintained inside the measurement and fed back into segmentation;
- the only way to report is through a gate that also decides whether a record exists at all.

---

## 2. Should the concerns be separated?

### 2.0 Separation analysis across the eight concerns

For each concern: where it lives today, what goes wrong because of that, and whether it should be a separate
component. The proposed component is described in 2.2 and in section 7.

**1. Pose estimation and anatomical integrity (frame level)**

- **Today:** MediaPipe upstream. The integrity checks are spread across:
  - visibility gates in `update()`;
  - `HeelLiftMeasure.obs`/`measure` (visibility, scale jump, shank bound);
  - `closeRep` (spike clipping).
- **Coupling problem:** integrity checks return `value: null` or change the value, and both silence detection (S1).
- **Separate?** Yes. It belongs to the Observation layer: per-frame annotations (seen, confidence, segment lengths,
  scale glitch, knee angle). It never decides anything about movement.
- **Phase 7 already has parts of this:** `joint-jump.ts`, `confident-error.ts`, `view.ts`, `anatomy.ts`. Section 7.12
  covers compatibility.

**2. Movement detection**

- **Today:** progress from the corrected ankle value against the reference, crossing `enterP` (`stepReps`).
- **Coupling problem:** it depends on the reference, the toe rule, `rearm`, the side map and the gates (S1, S2, S8).
- **Separate?** Yes, as part of the Segmenter. It uses a reference-free multi-landmark signal.

**3. Baseline calibration and lifecycle management**

- **Today:** split between `calibrate`/`commitCalibration` in the tracker, `measure()`/`reanchor` in heel-lift, and,
  in the attempts, `settle`/`dropProvisional`/`resolveProvisional`.
- **Coupling problem:** it is maintained inside the per-frame measurement and fed back into segmentation. Stillness is
  taken as rest. Its anatomical checks are measured against itself (S3, S4, S5).
- **Separate?** Yes, as a Reference manager. It has an explicit lifecycle (candidate, confirmed, revised, retired),
  takes candidates only from segmenter rest intervals, and refuses any change while an episode is open.

**4. Temporal movement segmentation**

- **Today:** the `stepReps` phase, plus `closeRep`'s duration and level gates, plus `endAtStanding`, plus `legsUp`
  (attempt 2).
- **Coupling problem:** ends are decided from the under-reading ankle. Episodes are kept open by a verification
  signal. Drops below the gates are silent (S6).
- **Separate?** Yes. Detection and segmentation together form the Segmenter: one state machine that owns episode
  boundaries and nothing else.

**5. Multi-joint corroboration**

- **Today:** knee `corroborate` (lower.ts), the hip check and under-read in `measurementInvalid`, `legsUp`,
  `toeUnsure`, `cameUp`/`roseInto`.
- **Coupling problem:** the same knee and hip signals are used to verify, to segment (`legsUp`) and to manage the
  reference (`reanchor`). That makes them circular (S4).
- **Separate?** Yes, as a Verifier stage per episode. It produces evidence: pass, fail or not-assessable with values.
  It never segments and never moves the reference.

**6. Range measurement and uncertainty**

- **Today:** `riseOf` (toe subtraction folded in), the peak clipping in `closeRep`, and a ruler from the torso.
  Uncertainty is not represented, only null versus a number.
- **Coupling problem:** a verification verdict (the toe rule) changes the number. There is no uncertainty interval,
  and no "estimated" label exists.
- **Separate?** Yes. A Range measurer per episode returns the measured ankle rise with an uncertainty band from
  within-session noise. It keeps the raw ankle, toe, knee and hip rises side by side. It could only give an
  "estimated" value behind an approved flag.

**7. Effective target evaluation**

- **Today:** `reachedFull` inside `closeRep`, against `repRule.target` scaled by `RANGE_FACTOR`. The target is not
  recorded per rep, and the server saves the original engine's target.
- **Coupling problem:** a target is evaluated even when the measurement cannot be trusted, which gives "go further" on
  an under-read. The saved target is wrong (prescription trace).
- **Separate?** Yes, as a Target evaluator. It runs only on measurable episodes and records the exact target, the
  tolerance, the source, the engine and the range level.

**8. Result classification and patient feedback**

- **Today:** `closeRep` (classification, recording, event), `PARTIAL_CUE`/`HOLD_CUE`, `notCounting()`, and view
  guidance in `stepSideView`.
- **Coupling problem:** recording is gated by the verification verdict, at `finish()`. A free-text reason is the only
  structure. Feedback is chosen inside the counting code.
- **Separate?** Yes, as a Classifier and recorder (the single writer) plus a Feedback mapper. The mapper turns
  structured reason codes into localised cues. A "go further" cue is never given for an unmeasurable episode.

Why the separation is worth having:
- Each owner rule becomes a property of one component, so it can be tested on that component alone.
- The reference stops being a single point of failure for "never silent".
- Uncertainty becomes explicit data, not a null.

Mapping to the pipeline below:
- Concern 1 is the Observation layer.
- Concerns 2 and 4 are the Segmenter.
- Concern 3 is the Reference manager.
- Concerns 5 and 6 are the Verifier and the Range measurer (the "Verifier" in 2.2 covers both; section 7 splits them).
- Concern 7 is the Target evaluator.
- Concern 8 is the Classifier and recorder, plus Guidance and Feedback.

**Yes, the concerns should be separated.** Separation itself is not the point. The point is that each of the owner's rules becomes a property of exactly
one component, which can be tested on that component alone. Today "never silent" depends on the reference, the toe
point, the view gate, the side map and the record gate together, so no single test can establish it.

### 2.1 Proposed pipeline (calf only)

Data flows one way. There are two explicit, typed feedback channels, and no other shared mutable state:

```
frames ──> [1 Observation] ──Obs──> [3 Segmenter] ──Episode events──> [4 Verifier] ──> [5 Target evaluator] ──> [6 Classifier & Recorder] ──> TrackerEvent[] / snapshot / finish()
                │                         │  ▲                              ▲
                │                         │  └─ RestInterval ──> [2 Reference manager] ── ReferenceVersion ──┘
                └── ViewState / Gap / Guidance ───────────────────────────────────────> [Guidance] ──> view / framing events
```

The two feedback channels:
- **Segmenter to reference manager:** rest intervals. The reference never feeds back into detection.
- **Reference manager to verifier and evaluator:** a versioned reference. An episode is measured against the reference
  version that was valid at its start. A reference change never edits an episode that is open.

The interfaces below are illustrative. They are not a specification to implement.

### 2.2 Components

**1. Observation (per frame, stateless except for smoothing windows)**

- **Responsibility:** turn a PoseFrame into one observation record. It does not decide anything about movement.
- **Inputs:** the smoothed `PoseFrame`; the existing gates computed as annotations: placement, visibility
  (`hiddenLandmarks`, `minVisibility`), and the body turn (`bodyTurn`).
- **Outputs:** `Obs { t, nearSide, sideConfidence, ankle, toe, heel, knee, hip, shoulder (picture y, each with a
  seen flag), bodyHeightPx, scaleGlitch, turnDeg, viewState, placed, visible, gapBefore }`.
- **Where the 60 deg rule sits:**
  - It is computed here, unchanged: entry above `sideViewMin` = `VIEW_SIDE_MIN` = 60, the existing 700 / 350 ms
    debounce, and the 5 deg exit band for guidance steadiness only.
  - `viewState` is an annotation. It never removes a frame from the segmenter.
- **Where tracking gaps sit:**
  - A gap of `TRACKING_GAP_MS` or more is an explicit `gapBefore` field on the next observation.
  - Frames that fail a gate are still delivered, flagged.
- **Invariant O1:** exactly one Obs per input frame. Nothing downstream ever lacks a frame without knowing why.

**2. Reference manager (per side)**

- **Responsibility:** own the standing reference of each side: its lifecycle and its history of versions.
- **Inputs:**
  - `RestInterval` messages from the segmenter: a stable interval between episodes, with its observations;
  - the current segmenter state, as a read-only "no open episode" token.
- **Outputs:** `ReferenceVersion { id, side, from, ankle, toe?, knee, hip, shank, ruler, status: candidate |
  confirmed, evidence }`, plus `reference-update` events (the existing `baseline-ready` / `baseline-update`).
- **Rules:**
  - **Candidates only from segmenter rest intervals.** Never from raw stillness. A hold is never a rest interval,
    because the segmenter knows it lies between a rise and a descent.
  - **Confirmation needs temporal evidence:** the next movement leaves the candidate upward and comes back to it. A
    candidate that the person later descends from (a tiptoe start, or a hold mistaken for rest) is rejected. The
    lower rest interval that follows replaces it.
  - **The first reference also needs the existing side-on rule and visibility.** "About 1 s of stable side-on
    standing" is applied to the rest interval.
  - **Downward revision** (standing lower than the reference) is allowed at rest. A heel cannot be below standing.
  - **Upward revision** needs anatomical evidence measured against an independent rest-posture model. Examples: the
    knee and hip *relative to the shoulder-to-ankle body height of the same interval*, and the knee angle. It is
    never measured against the reference that is being revised. It also needs the "no open episode" token.
- **Invariants:**
  - R1: no reference change while an episode is open. The token is required, so this is enforced by types.
  - R2: no reference from a frame interval that the segmenter has classified as rising, held or lowering.
  - R3: every change emits an event with its evidence.
  - R4: each episode records the reference version it was measured against.

**3. Segmenter: movement detection plus temporal segmentation (per side)**

- **Responsibility:** decide *when something moved*. It does not decide how much, or whether it counts.
- **Inputs:** the Obs stream only. It does not use the reference.
- **Signal:**
  - A reference-free composite of vertical change, normalised by body height in the picture.
  - It is built from several landmarks (ankle, knee, hip, shoulder).
  - The components are combined robustly, for example as a median of the components that are seen, so that one bad
    point, such as an under-reading ankle or a toe that rises with it, cannot hide a movement.
  - Detection works from local troughs and peaks: a rise from the preceding stable level, then a return toward it.
  - This is detection only. The value that is counted still comes from the verifier and the evaluator, using the ankle
    against the reference.
- **States:** `UNKNOWN` (no stable level seen yet, for example at start or after a gap), `REST`, `RISING`, `HELD`,
  `LOWERING`.
- **Outputs:**
  - `EpisodeOpened`;
  - `EpisodeClosed { id, side, t0, tPeak, t1, closeReason: returned | interrupted-gap | side-switch | session-end |
    left-position, startObserved: boolean, frames }`;
  - `RestInterval`.
- **Holds:** a hold is `HELD`. Only a descent toward the trough level ends it. The ankle reading alone never ends it.
- **Separate rises:** a return to the trough level, with a defined prominence, splits two episodes. The knee and hip
  being "up against a reference" never keeps an episode open.
- **Never silent across interruptions:**
  - After a gap, or on returning from the wrong view, the segmenter starts in `UNKNOWN`.
  - If the first stable level it then sees is followed by a *descent*, it reports an episode that was "already under
    way when tracking resumed" (`startObserved: false`).
  - The current `rearm` silence does not exist.
- **Invariants:**
  - G1: every `EpisodeOpened` is followed by exactly one `EpisodeClosed`, including at `finish()` (`session-end`).
  - G2: episodes never overlap, and no episode contains a `RestInterval`.
  - G3: a gap or a side switch inside an episode closes it with that reason. A new episode cannot inherit frames from
    across the gap.
  - G4: detection output does not depend on any `ReferenceVersion`. This is testable by giving the segmenter a
    deliberately wrong reference and getting identical episodes.

**4. Anatomical verifier (per episode)**

- **Responsibility:** decide whether the episode's ankle measurement can be trusted, and why not if it can't.
- **Inputs:** the episode's frames and its `ReferenceVersion`.
- **Outputs:** `Verification { measurable: yes | no | not-assessable, checks: [{ id, result: pass | fail |
  not-assessable, values }], ankleRiseCm (raw), toeRiseCm, kneeRiseCm, hipRiseCm, shankStretch, viewMedianTurn,
  sideOn: boolean }`.
- **Checks:** the existing rules become per-episode checks:
  - toe translation (now a *check*, never a subtraction that zeroes the value);
  - shank bound;
  - scale glitch;
  - one-frame spike;
  - hips rising with the ankle;
  - under-read (the knee and hip rise compared with the ankle rise);
  - the 60 deg side-on rule on the episode's median turn.
- **Knee and hip:**
  - They may corroborate.
  - An inferred heel elevation from the knee and hip is emitted only as `estimatedRiseCm`, clearly labelled, and
    only if the owner later approves a validated method. It never replaces `ankleRiseCm`.
- **Invariants:**
  - V1: the verifier never deletes or merges an episode. It can only mark it not measurable.
  - V2: every check reports pass, fail or not-assessable with its values.
  - V3: the verifier is a pure function of (episode, reference version). Replaying the same input gives the same
    verdict.

**5. Target evaluator (per episode)**

- **Responsibility:** compare a *measured* rise with the effective target.
- **Inputs:**
  - the `Verification`;
  - the effective target: `def.reps.target` (3.5 cm on the experimental engine) scaled by the clinician's range level
    (`RANGE_FACTOR`);
  - the completion tolerance (0.85);
  - the hold rule (`holdMs`).
- **Outputs:** `TargetResult { evaluated: boolean, reached: boolean | null, peakCm, heldMs, target: { goal, rest,
  tolerance, source: "engine built-in", engine, rangeLevel, rangeApplied } }`.
- **Invariants:**
  - T1: if `measurable !== yes`, then `evaluated = false` and `reached = null`. A "go further" cue is never emitted
    for an unmeasurable episode.
  - T2: the target recorded is exactly the target compared against (PRESCRIPTION-INTEGRITY R1-R3).

**6. Classifier and recorder (per episode, the single writer)**

- **Responsibility:** map (episode, verification, target result) to the existing record shape, emit the event, and
  keep the session result.
- **Mapping:**
  - `completed` / `completed-deviation`: measurable, target reached, held long enough.
  - `partial`: measurable, movement detected, target not reached.
  - `uncertain`: detected, not measurable, or interrupted. It carries a structured `reasonCode` as well as the
    existing localised reason text.
- **New record fields** (additive): `movementDetected: true`, `targetEvaluated`, `targetReached`, `target{...}`,
  `referenceVersion`, `closeReason`, `startObserved`, `checks`.
- **Invariants:**
  - C1: one record per `EpisodeClosed`, always, including `session-end` and `interrupted-gap`.
  - C2: events, snapshot counter and `finish()` come from the same record list, so C13 sync holds by construction.
    At `finish()` the records flushed at session end are returned in the result and in a final event list.
  - C3: only the classifier increments the counted-rep counter.

**Guidance (beside the pipeline)**

- It emits the existing `view`, `framing` and `visibility` events, with the existing rate limits
  (`VIEW_EVENT_MIN_GAP_MS`).
- It reads Obs annotations and never changes segmentation.

### 2.3 What separation buys

- Each owner rule maps to one component, with one invariant that can be tested on that component alone (section 3).
- The reference stops being a single point of failure for "never silent".
  - Today a bad reference produces silence or false outcomes.
  - In the proposed design a bad reference can only make an episode's *measurement* wrong or not evaluable. That
    shows up as "uncertain" with a reason.
- Many failure classes disappear by construction instead of by special cases:
  - the wrong-view re-arm;
  - a side without a reference;
  - `finish()` dropping open attempts;
  - merges caused by `legsUp`.
- The verifier can be tightened or loosened, for example the toe rule, without changing what is detected. Today such
  a change moves both detection and counting.
- Fewer numbers, each with one role. The 1.225 cm start level would no longer double as the stillness, re-anchor,
  `legsUp`, toe-contradiction and `roseInto` tolerance.
- Evidence becomes explicit. Records carry the reference version, the check results and the target. QA can then audit
  *why* a record came out as it did, from the record alone.

### 2.4 What separation does not buy

- **It does not fix the ankle under-read.** That is the pose model. On the phone, raises with knee and hip rises of
  6-9 cm will still be "movement detected, not measurable" unless a validated estimate is approved later.
- **The new segmenter needs its own new numbers.** At least the prominence for splitting rises and the stable-level
  tolerance, likely derived from noise measured within the session. Each needs a rationale, owner sign-off and a
  sensitivity analysis.
- **"Two movements" needs an operational definition.** For example: "the shoulder or hip came back within X of the
  rest level between them", decided from an independent source. Without that definition the no-merge rule cannot be
  frozen. See section 3.

---

## 3. Owner's rules: which component enforces each, and how it is tested

In the table, "Property test" means a generated test: many synthetic scenarios with known truth, randomised timing,
noise, sway, offsets and frame rate (15 and 30 fps), asserting the invariant on every one. "Phone" means the replay of
the recording.

| # | Owner rule | Component | Invariant | How it is tested |
|---|---|---|---|---|
| 1 | Reference only after about 1 s of stable side-on standing. Never from rotation, repositioning, movement, an elevated hold or a tiptoe start. | Reference manager (candidates only from `RestInterval`, confirmed by the temporal rule). Segmenter (classifies holds and tiptoe starts as not rest). | R2. The first reference version's interval has turn above 60 on every frame, is at least 1 s long and lies in a segmenter rest interval. | Property test: tiptoe start, a hold at the very beginning, turning in, stepping in, sway plus jitter at 30 fps (QA gap N1): no reference inside a rise or hold. Phone: no reference version before the first measured standing interval. |
| 2 | Re-reference only with independent anatomical and temporal evidence of genuine rest. Never during a raise or hold. Never because a reading is unexpectedly high. | Reference manager (needs the no-open-episode token; upward revision only with evidence relative to body height, never relative to the reference itself). | R1 and R4. No `reference-update` between `EpisodeOpened` and `EpisodeClosed`. An upward revision record names its anatomical evidence. | Property test: holds of 8-15 s with sway plus jitter (N1), a persistent knee/hip offset of 1.5-2.5 cm (N2), slow drift (N5): zero reference updates inside episodes. A unit test calls the reference manager without the token and expects a refusal. |
| 3 | Never silent: every genuine movement yields a report. | Segmenter (G1) and recorder (C1). | Every episode gets exactly one record. Detection does not depend on the reference (G4). | Property test: any scenario with N true rises gives at least N records overlapping them, with a wrong, missing or offset reference, toe rising, view drops, gaps and side switches. Phone: every shoulder-derived side-on rise (P5 list) overlaps a record. This includes 90.3-92.7, 97.1-98.2, 98.7-100.1 and 101.3-103.9 s (QA gaps "base-reported rises must stay reported" and the pre-existing silent paths). |
| 4 | One continuous movement gives exactly one report; two movements are never merged. | Segmenter (G2: trough splitting, no keep-open from verification signals). | No record spans a defined return to rest. No two records overlap one continuous movement. | Property test with ground-truth episode boundaries: holds with dips that are not returns (one record), and two rises with a return between them (two records), swept over the prominence parameter (sensitivity). Phone: 64.4-66.9 and 69.1-71.9 s give two records (QA gap "separated phone rises must not merge"), *once the owner has approved a definition of "came down between"* from an independent source. |
| 5 | Tracking interruptions and session end keep incomplete or uncertain records. | Observation (`gapBefore`), segmenter (`interrupted-gap`, `session-end`), recorder (C1, C2). | Every episode open at a gap or at `finish()` gets a record with `closeReason`. `finish()` never drops one, whatever the verifier says. | Property test: a gap at every phase of a raise. `finish()` called at every phase of a raise, including a valid held raise (QA gap "valid raise in progress at session end"): exactly one record each, never counted as complete unless it had returned. |
| 6 | The 60 deg side-on rule is unchanged. | Observation (computes the debounced view state as now). Verifier (the episode's median turn above 60 for `sideOn`). Classifier (`sideOn` false gives uncertain naming the view). | The constants `VIEW_SIDE_MIN`, `VIEW_DEBOUNCE_MS` and `VIEW_EXIT_BAND` are unchanged. A raise at or below 60 is never counted and never silent. | The existing C1/C3/D3/A1 rows, unchanged. A new property: a rise made at 55-60 deg gives an uncertain record naming the view, never silence. |
| 7 | No invented clinical thresholds. Every new number has a rationale and a sensitivity analysis. | All components. One constants module per component, each entry with its derivation. | Each number has one role. A test lists the constants and fails if one is added without a documented entry. | A sensitivity sweep, x0.5 to x2 for each new number on its own, over the full property suite plus the phone replay. Results published before integration. |
| 8 | Knee and hip may corroborate, but must not stand in for the measured heel height without validation. Inferred elevation is labelled "estimated". | Verifier. | `ankleRiseCm` is the only measured value. `estimatedRiseCm` exists only behind an owner-approved flag and never feeds `reached`. | Type-level separation. Test: with the ankle not measurable, `targetEvaluated` is false even when the knee and hip rose. |
| 9 | "Movement detected" is reported separately from "target reached". The saved result records the target actually counted against. | Target evaluator and recorder. | T1 and T2. Each record carries `movementDetected`, `targetEvaluated`, `targetReached` and `target{goal, rest, tolerance, source, engine, rangeLevel, rangeApplied}`. | Table-driven tests across the range levels (PRESCRIPTION-INTEGRITY R1-R7). The 12 Dec case: a 3.6 cm raise is target reached against 3.5 cm, and the saved goal is 3.5. |
| 10 | Calf only. Other exercises unchanged. | Wiring: the pipeline is used only when the definition opts in. | The 24 other definitions never construct the pipeline. | The existing 288-replay identity check (event streams, snapshots, `finish()` hashes) on every candidate. Every existing test file has the same counts. |

Points the criteria must settle **before** any implementation (they are criteria gaps, not engineering choices):
- **The definition of "two movements".** Which independent signal decides "came down between", and by how much. The
  shoulder trace used for P5 comes from the same pose model.
- **Whether a rise the segmenter detects with `startObserved: false`** (already up when tracking resumed) is reported
  as uncertain. My recommendation is yes, "started before tracking resumed".
- **C13 at session end.** How a record flushed at `finish()` appears in the live event stream. For example, a final
  event returned by `finish()`, or the app reading `finish().uncertain`. The app's saving path must agree.
- **The reference-free detection signal.** It is new behaviour, and its false-detection rate on standing sway and
  camera bob needs its own frozen rows. The existing C12, A2-1 and D8 rows cover part of this.

---

## 4. Evidence limits

**What exists:**
- One barefoot phone run by one person (the owner), in one room, at about 15 fps. The person turned between raises,
  stood at 46-61 deg between raises and was side-on only while raised.
- Truth for that run is derived from the shoulder height in the same pose-model output. It is not independent of the
  landmarks under test.
- The owner's count covers only the three early raises with long holds.
- Earlier phone runs (11 Dec) have even less truth.
- Synthetic stick-figure sequences (`lunge-synthetic.ts` side frames) with programmed lifts, noise, turns and gaps.

**What these can establish:**
- That the logic meets its invariants under the perturbations someone thought to simulate. Examples: never silent, no
  merges, no reference inside an open episode, records at a gap or at session end.
- Generated property tests make this much stronger than hand-picked rows.
- That non-calf behaviour is unchanged (the identity replays).
- That on *this* recording, specific known failures no longer happen (regression).

**What these cannot establish:**
- How the pose model places the ankle, heel and toe on other people, other footwear, other cameras, angles, lighting
  or clothing. The under-read and the toe rising with the ankle were found only on the phone, and simulation
  reproduces them only after they were found.
- Detection sensitivity and specificity in real use, and how accurate any centimetre value is. **No clinical accuracy
  claim can be made, and none is made here.**
- Whether any threshold transfers beyond this one person and setup. A number tuned against one run is fitted to that
  run.
- Whether the 60 deg rule excludes too many real raises for people who, like the owner, square up only while raised.

**What further recordings would be needed before any of this is trusted.** These are suggestions. The sizes should be
planned with someone qualified in study design. I am not proposing numbers.

- **Independent truth, recorded at the same time:**
  - a second camera, side-on at foot height, with frames annotated by a person who has not seen the engine's output
    (heel-off and heel-down times, peak heel height against a ruler or a floor marker); or
  - a simple contact or marker device under or on the heel.

  The engine's own landmarks must never be the truth source (evidence discipline: separate truth sources).
- **People:** several adults of different heights, body builds, ages (including older adults, given the exercise's
  "elderly" tag), skin tones and clothing contrast at the ankle. Include people who need a support.
- **Conditions:**
  - barefoot, socks, slippers and shoes;
  - supported and free-standing;
  - short and long holds (1-15 s);
  - continuous raises without a pause;
  - small raises that do not reach the target;
  - turning between raises;
  - stepping out and back;
  - losing the camera mid-raise;
  - ending the session mid-raise;
  - phone height, distance and angle varied;
  - lighting varied;
  - 15 and 30 fps devices.
- **Held-out set:** the recordings split into a development set and a held-out set before any tuning. The held-out set
  is frozen first and evaluated once per candidate. Benchmark exceptions are not added after the results are seen.
- **Safety-direction rows:** standing still, sway and camera bob, so that the false-detection rate of the new segmenter
  is known.

Until then, any result should be labelled "SIMULATED" or "PHYSICAL replay, one participant, landmark-derived truth".

---

## 5. Options compared: A, B, C

### Mobile performance: measured base cost and method

**What I measured.**
- The current experimental calf tracker (c905544, `ExerciseTracker.update` with `HeelLiftMeasure`) replayed over the
  1,731 frames of the phone run, on the review desktop under Node 26.
- Cost: 32-61 µs per frame. The first pass, before JIT warm-up, was the slowest.

**Estimate for a mid-range Android phone.**
- Assumption: JavaScript there runs about 5-10 times slower.
- That gives about 0.2-0.6 ms per frame.
- The frame budget is about 66 ms at 15 fps, and inference takes about 54 ms per frame.
- So movement logic is about 1 % of the budget, or less. The bottleneck is pose inference, not the tracker.
- The 5-10x factor is an assumption, not a measurement. Before any decision that depends on it, measure on the device
  with the Phase 7 in-app profiler (P7.1).

### Option A. Minimal architectural correction

**Content.**
- Start from the unchanged engine 7963c00, not from attempt 2.
- Make three structural corrections, without a new module:
  1. **A single recording path.** Every attempt that reached the start level gets a record. That covers drops, gaps,
     view exits and `finish()` regardless of `measurementInvalid`, and it removes the silent branch of `closeRep`.
  2. **No reference change while `m.phase === "active"`.** This gates the knee/hip path in `reanchor`, and turns C9
     standing-rest ends into a segmentation decision instead of a re-anchor.
  3. **The toe rule as a flag, not a subtraction.** Detection keeps the raw ankle value. The rule only stops counting.

**Implementation effort:** small (days). Owner-approved criteria first.

**Technical complexity:** low to moderate. But it lands in the same order-dependent `update()` and `closeRep` (S10).

**Expected benefits:**
- It closes the record-gate silent paths (S6).
- It removes re-anchoring inside attempts.
- It removes detection loss caused by the toe rule.

**Regression risks:**
- Other exercises: low, because the changes sit behind `this.lift`.
- The calf raise: moderate. Removing the toe subtraction from detection brings back what candidate 1 was meant to
  suppress: camera bob, hops and landmark jumps starting attempts. Those are now reported as uncertain, not silent,
  but it means more uncertain records.
- C9 has to be re-implemented.

**Mobile performance:** no change (about 0.2-0.6 ms per frame, estimated).

**Validation requirements:**
- every frozen calf row;
- the five QA gaps;
- the phone replay;
- the 288-replay identity check;
- independent QA.

**What it cannot fix:**
- the reference taken while turning or inside a hold (stillness still stands in for rest: S5);
- holds ending on the ankle reading;
- a side without a reference (S8);
- the wrong-view re-arm (S2);
- the ankle under-read (pose model).

**Track record:** this is the kind of change that failed twice.

### Option B. A dedicated calf-raise movement engine, behind the existing ExerciseTracker interface, calf only

**Content.**
- The pipeline in sections 2 and 7, under `lib/motion-experimental/src/calf/`, with these components:
  - Observation and integrity;
  - Segmenter;
  - Reference manager;
  - Corroboration (the verifier);
  - Range measurer;
  - Target evaluator;
  - Classifier and recorder;
  - Feedback.
- It is selected by one optional definition field that only `calfRaise` sets.
- `ExerciseTracker`'s public API, its other 24 code paths and the app's `new ExerciseTracker(def, opts)` are unchanged.

**Implementation effort:** moderate to large. Three staged deliveries, each with criteria frozen first and its own QA
(section 7.13). The work is mostly tests: property generators and replay harnesses.

**Technical complexity:**
- Moderate.
- More modules, but each one is small and testable alone.
- The hard parts are new behaviour:
  - the reference-free detection signal;
  - the temporal confirmation of the reference.

  Both need new numbers with sign-off.

**Expected benefits:**
- Five failure classes are prevented by construction, not by special cases:
  - silent paths;
  - merges caused by keep-open;
  - re-reference during holds;
  - `finish()` losses;
  - side-switch silence.
- Uncertainty is explicit.
- Each owner rule is testable on one component.
- Records carry the target and the evidence.

**Regression risks:**
- Other exercises: low, if the opt-in field is the only entry point. Proven by the identity replays.
- The calf raise: certain behaviour changes. Some frozen calf rows assert old mechanisms or reason texts and must be
  restated (rule versus mechanism) *before* implementation.
- A new false-detection risk from the reference-free segmenter, on sway and camera bob. Covered by C12, A2-1, D8 and
  new rows.

**Mobile performance:**
- Estimated per frame:
  - a handful of landmark reads;
  - a robust combination of four to six vertical signals;
  - one-second rolling windows of about 15 samples, with medians;
  - one state-machine step;
  - the episode-level checks run once per episode, not per frame.
- Expected: the same order as today, under about 1 ms per frame on a mid-range phone (estimated).
- Memory: bounded windows plus one episode's frames (at most a few hundred). The episode buffer should be capped. A
  60 s hold at 15 fps is 900 frames, a few hundred KB at most.
- Confirm with an on-device profile before integration.

**Validation requirements:**
- per-component invariant tests;
- property-based scenario generators at 15 and 30 fps;
- all frozen calf rows (restated rows approved in advance);
- the phone replay;
- the 288-replay identity check and identical counts in all other test files;
- an on-device performance check;
- independent QA at each stage;
- before any accuracy statement: the physical validation of section 7.11.

**What it cannot fix:**
- The ankle under-read. It becomes "movement detected, not measurable", which is honest but not counted.
- The 60 deg rule excluding raises that are not side-on (by design).

### Option C. A reusable movement-recognition architecture for the whole 25-exercise library

**Content:** the same component pattern, generalised. Every exercise supplies a metric, a detection signal, a
reference policy, corroboration checks and a target. The shared stateful internals of `ExerciseTracker`
(`SideMachine`, `stepReps`, `closeRep`) are replaced.

**Implementation effort:** large (weeks to months). Every exercise family needs its own detection signal, reference
policy and criteria.

**Technical complexity:** high. Existing behaviour has to be reproduced exactly:
- Defect A/E handling;
- `restAdapt`;
- continuous reps;
- one-arm shadow;
- planted feet;
- holds;
- `attributeSide`;
- form faults.

**Expected benefits:**
- One consistent model across all exercises.
- Every exercise gets the never-silent and uncertainty guarantees.
- Easier to adopt Phase 7's integrity modules everywhere.
- These benefits are hypothetical for the other 24 exercises: no failure there currently calls for it.

**Regression risks:** high.
- It touches sprint-a3 (520), camera-remediation (67), phase4 and every other test file.
- Behaviour equivalence is hard to prove for exercises with little physical evidence.
- It conflicts with "calf only".

**Mobile performance:** similar per-frame cost per exercise (one exercise is active at a time), so about the same as
today. The added abstraction overhead is negligible against 54 ms of inference (estimated).

**Validation requirements:**
- full identity or equivalence replays for all 25 definitions;
- new property suites per exercise family;
- physical evidence per exercise;
- independent QA per family.

**What it cannot fix:** the same pose-model limits. It also adds risk where nothing is currently failing.

### Summary

| | A minimal | B calf engine | C full library |
|---|---|---|---|
| Effort | small | moderate to large, staged | large |
| Complexity | low to moderate (but inside a coupled structure) | moderate, isolated | high |
| Fixes the structural causes | S6 and part of S3/S1 | S1-S9 for calf | S1-S9 everywhere |
| Regression risk to other exercises | low | low (identity replays) | high |
| Mobile cost per frame | unchanged, about 0.2-0.6 ms | under about 1 ms (estimated) | about the same as today |
| Fixes the ankle under-read | no | no (makes it honest) | no |

## 6. Recommendation (for the owner to decide; not started)

**Option B.** It is the strongest option the evidence supports:
- Both failed attempts trace to structural causes (S1-S10). Option A leaves most of them in place.
- Option C takes on large risk for 24 exercises where no failure calls for it.
- Option B isolates the change behind one opt-in field. Its regression risk can be proven mechanically, with the
  identity replays.

**Option A's recording fixes as a stop-gap:** optional, and separately approved. Only the single recording path
(`finish()` and drops always record) is worth doing if test builds must stop losing raises while B is built.

**Order of work:** see section 7.13 and the Decision document.

---

## 7. Proposal for the next development session

> **PROPOSAL ONLY. NOT APPROVED CRITERIA.** Nothing in this section is frozen. Every number marked "proposed" needs a
> rationale, a sensitivity analysis and owner sign-off before it may be used. The acceptance criteria in 7.9 become
> binding only when the owner freezes them, before any implementation.

### 7.1 Module structure and file layout (option B)

```
lib/motion-experimental/src/calf/
  index.ts            createCalfEngine(def, opts): CalfEngine  (the only export used by tracker.ts)
  constants.ts        every number, with its role, derivation and sensitivity result (one role per number)
  observation.ts      PoseFrame + gate annotations -> Obs (concern 1)
  integrity.ts        per-frame anatomical integrity (segment lengths, knee angle, scale, confidence); adapter for
                      Phase 7 joint-jump / confident-error / view when merged (7.12)
  segmenter.ts        movement detection + temporal segmentation state machine (concerns 2, 4)
  reference.ts        baseline lifecycle per side (concern 3)
  corroboration.ts    per-episode multi-joint checks (concern 5)
  range.ts            per-episode range measurement + uncertainty (concern 6)
  target.ts           effective target evaluation (concern 7)
  classify.ts         classification + single recorder (concern 8)
  feedback.ts         reason codes -> localised cues and guidance (concern 8)
lib/motion-experimental/test/calf-engine/
  generators.ts       property-test scenario generators with ground truth (15/30 fps, noise, sway, offsets, gaps)
  *.test.ts           per-component invariants, then pipeline properties, then the existing frozen calf rows
```

How it connects:
- `tracker.ts` gets one branch. If `def.engine === "calf-v2"` (a new optional field set only by `calfRaise`), it does
  three things:
  - computes the existing gate states as annotations, without the early `return`;
  - forwards every frame to `CalfEngine.step`;
  - takes the events, snapshot and `finish()` data from the engine.
- Every other definition runs byte-identical code.
- `heel-lift.ts` stays in the repository, unused by the new path, until a separate clean-up decision.

### 7.2 Component responsibilities

| Component | Owns | Must never |
|---|---|---|
| Observation / integrity | Per-frame landmarks, confidence, segment lengths, knee angle, scale, view state, gap flags | Drop a frame, or decide anything about movement |
| Segmenter | Episode boundaries and rest intervals | Read a reference, or use any verification verdict |
| Reference manager | Reference versions per side | Change anything while an episode is open |
| Corroboration | Per-episode evidence that the episode was a heel raise | Delete, merge or extend an episode |
| Range | Measured ankle rise and its uncertainty | Substitute knee or hip rise for heel rise (an "estimated" value only behind an approved flag) |
| Target | Reached / not reached / not evaluable, and the exact target used | Evaluate an unmeasurable episode |
| Classifier and recorder | The one record per episode, events, counter, `finish()` | Write anything that is not produced from an episode |
| Feedback | Cues and guidance from reason codes | Emit "go further" unless the target was evaluated and not reached |

### 7.3 Data flow and TypeScript interfaces (sketches only)

```ts
interface Obs {
  t: number; gapBeforeMs: number; placed: boolean; visible: boolean;
  nearSide: Side; sideConfidence: number;
  turnDeg: number | null; view: { sideOn: boolean; debounced: "side" | "not-side" | "changing" }; // 60 deg rule unchanged
  y: Partial<Record<"ankle" | "heel" | "toe" | "knee" | "hip" | "shoulder", { v: number; conf: number }>>;
  bodyHeight: number | null; shinLen: number | null; thighLen: number | null; kneeAngleDeg: number | null;
  integrity: { scaleGlitch: boolean; jump: boolean; segmentImplausible: boolean };
}
type SegState = "unknown" | "rest" | "rising" | "held" | "lowering";
interface RestInterval { side: Side; t0: number; t1: number; obs: Obs[] }
interface Episode {
  id: number; side: Side; t0: number; tPeak: number; t1: number; startObserved: boolean;
  close: "returned" | "gap" | "side-switch" | "left-position" | "session-end"; obs: Obs[];
}
interface ReferenceVersion {
  id: number; side: Side; from: number; status: "candidate" | "confirmed" | "retired";
  ankle: number; toe: number | null; knee: number; hip: number | null; shinLen: number; ruler: number;
  evidence: string[];
}
interface Check { id: string; result: "pass" | "fail" | "not-assessable"; values: Record<string, number | null> }
interface Corroboration { checks: Check[]; consistent: boolean | null; sideOn: boolean; medianTurn: number | null }
interface Range { measurable: boolean; ankleRiseCm: number | null; bandCm: [number, number] | null;
  raw: { ankle: number | null; toe: number | null; knee: number | null; hip: number | null };
  estimatedRiseCm?: number; /* only behind an owner-approved flag, always labelled "estimated" */ }
interface TargetResult { evaluated: boolean; reached: boolean | null; heldMs: number;
  target: { goal: number; rest: number; tolerance: number; source: "engine built-in"; engine: string;
            rangeLevel: string; rangeApplied: boolean } }
interface CalfRecord /* extends the existing RepRecord, additive fields */ {
  movementDetected: true; episode: Episode; referenceId: number | null; corroboration: Corroboration;
  range: Range; target: TargetResult; classification: RepClassification; reasonCode: ReasonCode;
}
interface CalfEngine { step(o: Obs): TrackerEvent[]; snapshot(): Partial<TrackerSnapshot>; finish(): CalfRecord[] }
```

The flow for each frame:
1. `Obs` goes to the Segmenter, which produces Episode events and RestIntervals.
2. RestIntervals go to the Reference manager, which produces versions.
3. When an episode closes, the chain runs in this order: corroboration(episode, ref), then range(episode, ref,
   corroboration), then target(range), then classify, then record, then feedback.

### 7.4 Movement-state transitions (Segmenter, per side)

```
UNKNOWN --stable level >= W_stable--> REST
UNKNOWN --descent to a stable level--> REST   [emits Episode(startObserved=false) for the descent]
REST    --composite rise >= P_rise above rest level--> RISING   [EpisodeOpened]
RISING  --composite stops rising for >= T_peak--> HELD
RISING  --composite falls >= P_drop from peak--> LOWERING
HELD    --composite falls >= P_drop from hold level--> LOWERING
HELD    --composite rises >= P_rise again--> RISING            (same episode)
LOWERING--composite within P_return of the episode's start level and stable--> REST  [EpisodeClosed(returned); RestInterval]
LOWERING--composite rises >= P_rise from the trough--> RISING  [EpisodeClosed(returned) at the trough; EpisodeOpened]
any active state --gap >= TRACKING_GAP_MS / near side changes / leaves placement--> UNKNOWN  [EpisodeClosed(gap|side-switch|left-position)]
any active state --finish()--> [EpisodeClosed(session-end)]
```

Notes:
- "Composite" is the robust combination of the vertical rises of the seen landmarks (ankle, knee, hip, shoulder),
  each normalised by body height in the picture.
- `P_rise`, `P_drop`, `P_return`, `T_peak` and `W_stable` are proposed engineering numbers, derived from noise
  measured within the session (for example, a multiple of the standing-noise p95 measured in rest intervals). Each
  needs a sensitivity sweep at x0.5-x2.
- The view state and the reference never appear in this diagram.

### 7.5 Baseline management rules (Reference manager)

1. **Candidates come only from segmenter `RestInterval`s.** The interval must:
   - last at least about 1 s (the existing `STATIONARY_WINDOW_MS`);
   - be side-on on every frame (the existing 60 deg rule);
   - have the near ankle, knee and hip seen.
2. **A candidate becomes confirmed when the next episode starts from it and comes back to it** (temporal evidence:
   movements start and end at rest). If the next movement from a candidate is a descent (a tiptoe start, or a hold
   taken for rest), the candidate is retired, and the lower interval that follows becomes the candidate.
3. **Episodes before the first confirmed reference** are recorded as "starting position not measured" (owner's
   decision), never counted. They are never silent.
4. **Downward revision** (a confirmed rest interval lower than the reference by more than its uncertainty band) is
   allowed only in REST.
5. **Upward revision** is allowed only in REST, and only with anatomical evidence that is independent of the reference.
   Within the interval itself:
   - the knee angle is at its standing value (straight knee);
   - the shin length matches the side's standing shin length;
   - the ankle-to-hip and ankle-to-shoulder heights relative to body height match the standing posture model.

   "The reading is high" is never evidence.
6. **A side seen for the first time** gets its own candidate from its own rest interval. Until it has one, its episodes
   are recorded "starting position not measured (this side)". They are never null and never silent.
7. **Every version change emits `baseline-update` with its evidence.** Records store the `referenceId` they were
   measured against. A reference change never edits a closed record.

### 7.6 Anatomical consistency checks (integrity per frame, corroboration per episode)

Each check returns pass, fail or not-assessable, with its values, and is weighted by landmark confidence. None of
them deletes an episode.

- **Shin-length consistency.** The knee-to-ankle picture length, relative to body height, should stay within the
  side's standing value plus or minus its own noise band. In a true heel raise the shin is rigid.
  - Stretching (35 to 40-41 cm on the phone) means the ankle point under-reads. The episode's measured rise is then
    "not measurable" (with the value recorded), not a partial.
  - Shrinking means a landmark jump (the 11 Dec run 1 case).
- **Knee-angle stability.** A heel raise keeps the knee angle roughly constant (170-174 deg standing and raised on the
  phone).
  - A large change means knee extension or flexion is driving the hip and knee rise (squat, bob). Then the knee and
    hip cannot corroborate.
  - The tolerance is proposed, from the session's standing noise.
- **Segment-length plausibility.** Thigh, shin and foot (ankle to toe) lengths relative to body height should stay
  within each segment's session noise band, and the shank-length gross bound stays (owner-approved).
  - Sudden changes are flagged as integrity "jump". This reuses the Phase 7 `ConfidentErrorDetector` / `JointJumpGuard`
    when merged.
- **Toe behaviour.** The toe rising with the ankle is a *check* ("foot translated or toe point unreliable"), not a
  subtraction.
- **Vertical coherence.** The ankle, knee and hip rise in the same direction at the top. This is the existing hip and
  knee corroboration, now measured against the episode's own pre-episode rest interval, not the stored reference.
- **Confidence weighting.**
  - Each landmark's contribution to the composite and to the checks is weighted by its visibility and presence.
  - A landmark below the engine's minimum (0.5) makes the check that uses it not-assessable. It is never imputed.
  - Weights are monotone in confidence. The exact function is proposed, and needs a sensitivity analysis.

### 7.7 Uncertainty handling

- **Range is `ankleRiseCm` plus a band.** The band comes from the noise in the episode's rest interval and the
  reference's noise, combined.
- A value whose band crosses the completion level is "target not evaluable (measurement uncertain)", not partial and
  not complete. This rule needs owner approval because it changes how borderline raises are classified.
- **Every non-counted record has a structured `reasonCode`:**
  - `start-not-measured`;
  - `not-side-on`;
  - `interrupted-gap`;
  - `session-end`;
  - `side-switch`;
  - `ankle-under-read`;
  - `toe-unreliable`;
  - `landmark-jump`;
  - `hips-not-seen`;
  - `hips-not-rising`;
  - `implausible-rise`;
  - `band-crosses-target`.

  Each code has one localised text in `feedback.ts`.
- **An "estimated" heel rise** from knee and hip is never computed in production unless the owner approves a method
  validated against independent truth (7.11). Even then it is labelled "estimated" in the record, the UI and reports,
  and never feeds `reached`.

### 7.8 Proposed acceptance criteria (to be frozen by the owner before implementation)

Each row runs at 15 and 30 fps, with plain and app options. "Gen" means a property-test generator: many randomised
scenarios with known truth.

- **K1 Never silent (Gen).** Every true rise overlaps exactly one record. Cases:
  - wrong, offset or missing references;
  - toe rising with the ankle;
  - ankle under-read (the shin stretched by 10-15 %);
  - view exits;
  - gaps;
  - side switches.
- **K2 No merge, no split (Gen).**
  - Two rises with a return between them give two records.
  - A hold with dips that are not returns gives one record.
  - Sweep the prominence parameter.
- **K3 No reference change inside an episode (Gen).**
  - 8-15 s holds with 1 cm sway plus 0.5 cm jitter at 30 fps. **QA gap 1.**
  - Holds at 15 fps.
  - Slow drift.
- **K4 Persistent knee/hip offset (Gen).** The knee and hip read 1.5-2.5 cm up from the start. **QA gap 2.**
  - Every raise is recorded.
  - None is merged.
  - No silence.
- **K5 Reported rises stay reported (phone).** Every rise the unchanged engine 7963c00 reported still gets a record.
  **QA gap 3.**
- **K6 Separated phone rises do not merge (phone).** 64.4-66.9 and 69.1-71.9 s give two records. **QA gap 4.** This
  is conditional on the owner approving the independent "came down between" definition.
- **K7 A valid raise in progress at session end is recorded (Gen and phone-style).** The raise is held, or rising, or
  lowering when `finish()` is called. **QA gap 5.**
  - Exactly one record, `session-end`.
  - Never counted as complete unless it had returned.
- **K8 Reference only from side-on rest (Gen).**
  - Cases: turning in, stepping in, tiptoe start, a hold at the start, sway plus jitter.
  - No confirmed reference from any interval the truth labels as raised or moving.
- **K9 Safety (unchanged frozen rows).** C4, C5, C12, A2-1, A4-1 and D8 give no counted rep, and no partial, from:
  - jumps;
  - bob;
  - hops;
  - jitter;
  - scale glitches.

  The new segmenter may record such events as "uncertain". The owner must decide whether uncertain records of
  non-movements are acceptable, and if so, an upper bound per minute of standing.
- **K10 The 60 deg rule is unchanged.** The C1, C3, D3 (as amended) and A1 rows hold.
- **K11 Target integrity.** Records carry the target fields, and the PRESCRIPTION-INTEGRITY R1-R4 cases hold for the
  calf raise.
- **K12 Other exercises unchanged.** 288 of 288 identity replays, and identical counts in every other test file.
- **K13 Performance.**
  - Added per-frame cost on the reference mid-range phone at most a stated budget (proposed: 2 ms, p95), measured with
    the Phase 7 profiler.
  - Bounded memory per episode.
- **K14 Rows that assert mechanisms.** Existing calf rows that assert old mechanisms are restated by the owner before
  implementation, with the reason recorded. They are never restated after results are seen.

### 7.9 Independent QA methodology

- QA is a separate agent or person who did not write the candidate, working in a separate worktree.
- QA reproduces the results against both the base 7963c00 and the candidate.
- QA runs the frozen rows. It also runs an adversarial set that QA writes *after* reading the candidate, aimed at:
  - the new numbers (at x0.5 and x2);
  - interleavings of gaps, view exits and side switches at every segmenter state;
  - long sessions (at least 10 minutes) for bounded memory.
- **Mutation checks:**
  - remove the "no open episode" token check;
  - make `finish()` skip a flush;
  - let the segmenter read the reference.

  The relevant property tests must fail on each mutation.
- QA reports PASS/FAIL per row, with evidence labelled SIMULATED or PHYSICAL. A skipped physical row is "not
  verified", never "met".
- Any failure means the candidate is kept on its branch, reverted from the integration path and reported. Criteria are
  never edited to pass.

### 7.10 Regression protection across all 25 exercises

- The opt-in field is the only entry point. A test asserts that only `calf-raise` sets it.
- The 288-replay identity check runs on every candidate commit:
  - all phone runs;
  - the 24 other definitions;
  - counting-window and all-frames modes, plain and app;
  - comparing event streams, per-frame snapshots and `finish()` hashes against 7963c00.
- Every existing test file must keep identical pass counts: sprint-a3 520, camera-remediation 67, phase4 35 and the
  rest.
- `tsc --noEmit` must be clean.
- `lib/motion` must have zero changes, checked with `git diff --stat` in QA.

### 7.11 Physical smartphone validation plan

This is a plan, not a claim. Sizes are to be set with someone qualified in study design.

- **Truth source, independent of the pose model:**
  - a second camera at foot height, side-on, with a ruler or floor marker; frames annotated by a person blind to the
    engine's output: heel-off, peak, heel-down, peak heel height;
  - optionally, a simple heel contact switch.
- **People:**
  - several adults across heights and builds;
  - ages including older adults;
  - a range of skin tones;
  - some who need a support.

  Consent and data handling follow the project's rules. Recordings stay outside Git.
- **Footwear:** barefoot, socks, slippers and closed shoes.
- **Clothing at the ankle:** shorts or rolled trousers, long loose trousers, long dark trousers on a dark floor.
- **Camera:**
  - height at the floor, at knee and at hip level;
  - distance 1.5-3.5 m;
  - angle exactly side-on, about 65 deg and about 55 deg (the last must not count, by the 60 deg rule);
  - phone handheld versus on a stand.
- **Lighting:** daylight, indoor warm light, backlit window, dim.
- **Movements:**
  - holds of 0, 1, 3, 8 and 15 s;
  - speeds slow (3 s up / 3 s down), normal and brisk;
  - continuous raises without a pause;
  - small raises below the target;
  - supported raises;
  - turning between raises;
  - stepping out and back;
  - covering the camera mid-raise;
  - ending the session mid-raise;
  - standing still for 60 s (false detections);
  - camera bumps.
- **Devices:** at least one mid-range Android phone at about 15 fps (the reference device for K13) and one at 30 fps.
- **Analysis:**
  - Split development and held-out recordings before any tuning. Freeze the held-out set first.
  - Report detection agreement (per rise), segmentation boundary differences and measured-versus-annotated heel rise
    with uncertainty. These are descriptive agreement statistics only.
  - No clinical accuracy or superiority claim.

### 7.12 Future compatibility with TrueMotion Phase 7

What I read (without modifying anything): `feat/truemotion-mobile-optimization-v7` at 1f9781e, PR #21. Its
`lib/motion-experimental/src` already contains:
- `view.ts`: `ViewEstimate`, `SIDE_MIN = 60`, a dead band and hold;
- `joint-jump.ts`: `JointJumpGuard`;
- `confident-error.ts`: `ConfidentErrorDetector`, using segment-length abrupt-change "episodes";
- `anatomy.ts`: proxies labelled `"estimated-3d" | "image-2d"`.

Its commit 5b57e06 changes the view gate so that it "withholds only view-dependent measurements". It does not have
the calf `heel-lift.ts` lineage.

Compatibility measures:
- **Define the calf Observation and integrity layer as an adapter interface** (`IntegritySource`), so that once Phase
  7 is merged, its view estimate, joint-jump guard and confident-error detector feed the `Obs` annotations. They would
  not be reimplemented. Until then, the calf layer uses the current engine's equivalents.
- **The view rule must stay the owner's 60 deg rule** with the current debounce. If Phase 7's `viewOf` is adopted, an
  identity test must show the calf-raise view decisions are unchanged, or the owner must approve the difference
  explicitly.
- **Phase 7's direction, "the view gate withholds only view-dependent measurements"**, matches this proposal: view as
  an annotation, with detection continuing.
- **Use the same "estimated" source labelling** as Phase 7's `anatomy.ts`, so that UI and playback treat estimated
  values consistently.
- **Performance:** Phase 7 added regional models (hands, face) and size-skip rules. K13 must be measured on the Phase 7
  build as well as on the current one, because inference headroom differs.
- **The merge order is the owner's decision.** The calf module touches only `src/calf/`, one optional definition field
  and one branch in `tracker.ts`. That keeps a later merge of the Phase 7 changes to `tracker.ts` small.

### 7.13 Proposed sequence for the next session

1. **Owner freezes the criteria** (7.8), the "two movements" definition, the C13-at-finish rule and the restated rows.
   No code until then.
2. **Stage 1:** observation, integrity and segmenter, in shadow mode (run in tests and replay only). Rows K1, K2, K4,
   K5, K6 and K7 (the segmentation parts), K9 and K12. Then independent QA.
3. **Stage 2:** the reference manager, in shadow. Rows K3 and K8. Then QA.
4. **Stage 3:** corroboration, range, target, classifier and feedback. The engine now drives events. All rows, the phone
   replay and K13 on the device. Then QA.
5. **In parallel:** the physical validation protocol (7.11) is prepared and approved. No accuracy statement before it
   runs.

---

## Appendix A. Replay summary (owner's 12 Dec run; summary numbers only)

| Engine | First measured reference | Outcomes | No outcome at all (side-on shoulder rises, P5 list) |
|---|---|---|---|
| 7963c00 (unchanged) | 26.2 s, while still turning and stepping in | uncertain 26.4-35.8 (view, peak 18.8), uncertain 101.5-104.4 (under-read), rep 115.0-127.1 | C2, C3, 60.7-61.6, 64.4-66.9, 69.1-71.9, 90.3-92.7, 97.1-100.1 |
| bfeba83 (attempt 1) | 60.4 s | uncertain x3 "start not measured" (C1, two pieces of C3), rep 60.5-62.0, rep 69.3-72.0, partial 91.2-92.6, uncertain 101.5-104.4, rep 115.1-119.1 (ends about 5 s before the descent; after it the knee and hip read about 0 while held) | C2, 64.4-66.9, 97.1-100.1 |
| c905544 (attempt 2) | 62.8 s | uncertain x4 "start not measured" (26.4-35.8, 40.7-47.7, 50.5-56.6, 60.5-62.0), uncertain 64.5-72.9 (merges two rises; `legsUp` true throughout), rep 115.0-124.1; reference updates 93.6, 104.2, 105.4, 112.3, 125.0 s | 90.3-92.7 (`rearm` true while raised), 97.1-98.2, 98.7-100.1, 101.3-103.9 (left side: value null until its first reference at 104.2 s) |

## Appendix B. Files and functions cited

- `lib/motion-experimental/src/tracker.ts`: `ExerciseTracker.update`, `stepSideView`, `stepLift`, `dropAttempt`,
  `endAtStanding`, `abandonAfterGap`, `abandonRep`, `returnedBeforeGap`, `stepReps`, `closeRep`, `measurementInvalid`,
  `corrReference`, `finish`, `SideMachine` (`rearm`, `legRest`/`legStart`, `legsUp`, `toeUnsure`). Attempt 2 also
  adds `restartStart`, `resolveProvisional` and `reexpress`.
- `lib/motion-experimental/src/heel-lift.ts`: `HeelLiftMeasure.measure`, `reanchor`, `stillWindow`, `calibrate`,
  `commitCalibration`, `riseOf`, `refOf`, `steady`. Attempts 1 and 2 also add `settle`, `cameUp`, `roseInto` and
  `drifting`; attempt 2 alone adds `settledAnkle`, `legsUp` and `valueOf`.
- `lib/motion-experimental/src/exercises/lower.ts`: `calfRaise` (`laterality: "bilateral"`, `reps.target 3.5`,
  `corroborate`, `sideViewMin`, `measurement`).
- `lib/motion-experimental/src/types.ts`: `LiftMeasurement`, `LiftMeasurementReading`.
- App construction sites (unchanged under option (b)): `artifacts/web/src/components/ExerciseRun.tsx` (around line
  266) and `artifacts/web/src/pages/TryItPage.tsx` (around line 150).

---

## Decision document

**Recommended option: B.** A dedicated calf-raise movement engine (the pipeline of sections 2 and 7), behind the
existing `ExerciseTracker` interface, calf only. Delivered in three stages, each gated by criteria frozen in advance
and by independent QA.

Optional and separate: option A's single-recording-path fix as a stop-gap. `finish()` and every drop would always
record. Approve this only if test builds must stop losing raises before stage 3.

**Why.**
- Both failed attempts, and the silent paths that were already there, trace to structural causes (sections 1.2-1.3):
  - detection coupled to the reference and to a corrected value;
  - stillness standing in for rest;
  - the reference maintained inside the measurement and fed back into segmentation;
  - "independent" knee/hip evidence measured against that same reference;
  - one record path gated by verification verdicts.
- Option A leaves most of these in place.
- Option C adds high regression risk to 24 exercises where no failure calls for it.
- Option B removes these causes for the calf raise by construction. Its isolation from the other exercises can be
  proved mechanically.

**Evidence that supports it:**
- The code reading of 7963c00, bfeba83 and c905544 (section 1).
- My replays of the 12 Dec phone run on all three engines (Appendix A). They confirm each mechanism:
  - the base's reference taken while turning (26.2 s);
  - attempt 1 ending the hold at 119.1 s and re-anchoring onto it;
  - attempt 2's `legsUp` keeping 64.5-72.9 s open across two rises;
  - `rearm` silencing 90.3-92.7 s;
  - the left side's null values silencing 97.1-103.9 s.
- QA's synthetic adversarial outputs, for example N2: no outcome at a 2.5 cm offset.
- A desktop timing of the current calf tracker: 32-61 µs per frame.

**Limits of that evidence:**
- One barefoot phone run, by one person, with truth derived from the same pose model's shoulder trace.
- Synthetic stick figures that reproduce only what was modelled.
- Mobile cost extrapolated from desktop, not measured on the device.
- No independent heel-height truth exists, so nothing here supports any accuracy claim, and none is made.
- Option B is expected to make the phone's under-read raises "movement detected, not measurable", not counted. It
  cannot correct the pose model.

**Approvals needed from the owner (each separately):**
1. **Choose option B** as a new workstream, not "attempt 3" of the stopped baseline patch, on a new branch from
   7963c00 in `lib/motion-experimental` only.
2. **Freeze the acceptance criteria** (section 7.8, as edited by the owner) before any code. This includes:
   - the five QA gaps (K3, K4, K5, K6, K7);
   - the independent definition of "two movements" for K6;
   - the rule for how a record flushed at `finish()` meets C13;
   - whether uncertain records of non-movements are acceptable (K9), and their bound;
   - the per-frame performance budget (K13).
3. **Restate the existing calf rows that assert old mechanisms** rather than rules (K14), item by item, before
   implementation.
4. **Approve the new numbers**, each with its rationale and sensitivity analysis. They must be presented before they
   are used:
   - the segmenter's `P_rise`, `P_drop`, `P_return`, `T_peak` and `W_stable`;
   - the integrity noise bands;
   - the confidence-weighting function;
   - the band-crosses-target rule (7.7).
5. **Approve the staged plan** (7.13): stages 1 and 2 in shadow mode, with independent QA after each stage, and stage 3
   driving events only after QA has passed stages 1 and 2.
6. **Optional:** approve option A's single-recording-path stop-gap, under its own frozen rows.
7. **Separately:** approve the physical validation protocol (7.11), including the independent truth source, the
   participants and data handling. Any "estimated" heel-rise method stays out of scope until validated against that
   truth.

Not requested and not to be done: changes to `lib/motion`, to Phase 7 (`feat/truemotion-mobile-optimization-v7`,
1f9781e), or to the frozen benchmarks; a third baseline patch; clinical thresholds or accuracy claims.
