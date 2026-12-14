# Camera defect register (master)

This is the single list of documented camera defects and limitations. Each entry points to where its evidence is
recorded. Nothing here is newly measured. Update the status line when an item changes; don't delete entries.

Status values:
- **open**: not fixed.
- **limitation**: documented and accepted for now.
- **fixed**: in code. Physical verification is stated separately.
- **rejected fix**: a candidate fix was tried and rejected.

Severity is given only where it was recorded earlier.

Sources:
- H = docs/DEVELOPMENT-HANDOVER-2026-12-13.md §5
- CE = docs/camera-evidence/

| ID | Area | Defect | Evidence | Status |
|---|---|---|---|---|
| D-01 | Person tracking | Stale background-person memory rejected the patient for up to 15.8 s (diagonal curl: 18–24 % accepted from 100 % detected) | a226bd5 benchmark | fixed (a226bd5); physical verification pending |
| D-02 | Person tracking | Same-sized person entering the patient's spot within one missed frame is delivered without readiness; no identity recognition | H §5 | limitation |
| D-03 | Person tracking | A person-like source in view from the start (mirror, TV, poster) can block the first lock | H §5 | limitation |
| D-04 | Person tracking | A source overlapping the patient withholds 23–49 % of frames (simulated) | H §5 | limitation |
| D-05 | Person tracking | Body-size continuity range 0.75–1.33x is provisional (one person) | H §5 | limitation |
| D-06 | Viewpoint | A rep can count when its top passes during an unseen gap under 1 s (under-measured, not invented); VP8 tests only the debounce (BL-10) | H §5, 8086f76 | limitation |
| D-07 | Calf raise | No accepted architecture; baselines 1 and 2 and option-B Stage 1 rejected; the 12 Dec retest showed about 70 s of lost tracking and no counting | H §5, H §6 | open |
| D-08 | Pose model: feet | Feet and ankles unreliable side-on and at the frame edge (presence < 0.5 near the bottom) | H §5 | open |
| D-09 | Pose model: far leg | Far leg in side views available about 24 % of frames | CE 2026-12-14 independent-validation results | open |
| D-10 | Measurement | Tracker gate admits joints at visibility 0.2–0.5 (48–93 % of measured side-squat frames) | CE independent-validation results | open |
| D-11 | Measurement | Smoothing (M2) makes squat bottoms 5–17° shallower and 75–150 ms later than the model's 3D output | CE independent-validation results | open |
| D-12 | Measurement | 2D and 3D knee angles agree only in side views | CE independent-validation results | open |
| D-13 | Measurement | World-frame orientation flips; candidate c883a1f failed AR1, AR2, AR3 and AR5 | CE anatomical-reliability | rejected fix; defect open |
| D-14 | Measurement | Far-side heel world-coordinate instability (no exercise uses it); posture-dependent thigh-length bias | CE regional-depth findings (fd25714) | open |
| D-15 | Neck | Full-body model poor for neck exercises: availability 19 % (side bend) and 32 % (chin tuck) in batch 1. Face tracker worse (yaw jumps up to 31°); face-assisted counting stays disabled | H §5, batch-1 analysis | open |
| D-16 | Classification | Elbow flexion 17 full / 44 partial; glute bridge 0 full / 4 partial. No independent counts, so not confirmed as a defect | batch-1 analysis; prescription integrity 249d466 | open (unverified) |
| D-17 | Shared library | Source-code risks BL-1 to BL-10, e.g. squat adaptation, glute-bridge reference, range-dependent start/return. Not failure rates | docs/dev-notes/2026-12-13/reviews/exercise-library-audit-2026-12-12.md | open |
| D-18 | Physical UX | 12 Dec retest: 2 of 9 exercises satisfactory (squat, elbow flexion). Calf very poor; lunge, glute bridge, three neck exercises and shoulder flexion have issues | retest feedback 12 Dec | open |
| D-19 | Performance | Phone pose throughput 13–15 poses/s; main thread busy 81–83 % | CE Phase 7 physical results (bdb2c77) | open |
| D-20 | Performance | Camera auto-exposure caps capture at about 20 fps; 25 ms manual exposure gave 29.9 fps | CE bottleneck isolation (cec6dea) | open |
| D-21 | Performance | Two-person inference 55.5 ms against 32.9 ms for one person | cec6dea | open |
| D-22 | Performance | GPU worker cut main-thread load to 6 % but raised capture-to-drawn latency to 112/167 ms (from 79/122) | Phase 7 physical (eb4ebaf) | rejected fix |
| D-23 | Performance | Adaptive person inference (d29de3e) and SSD MobileNetV2 detector (about 52 ms against an 8.7 ms budget, 6fce4fd) | CE adaptive / detector | rejected fixes |
| D-24 | Lifecycle | Incomplete sets could not finish | End Set (feat/set-completion-framing) | fixed |
| D-25 | Framing | Lower-body exercises started with feet out of frame | start-only ankle margin (approved 90 %) | fixed; physical confirmation pending |
| D-26 | Model lab (day 1) | MoveNet start-up 6–7 s (TF.js backend start in the worker) | CE movement-intelligence-v1-day1 | open |
| D-27 | Model lab (day 1) | MediaPipe first inference 1.6–5 s on desktop (GPU warm-up); later frames 60–75 ms. Day 3: the orchestrator keeps the first call out of its cost estimates, but frames offered during warm-up are still superseded (17–25 of 40 per demo) | CE movement-intelligence-v1-day1 (day 3 section) | open (mitigated in estimates only) |
| D-28 | Model lab (day 1) | First cold-browser run of the 5-model demo stalled with no output for 15 min; not reproduced in 7 later runs; cause unknown | CE movement-intelligence-v1-day1 | open (unexplained) |
| D-29 | Phase 9 | RTMW3D blocked at the A5 RAM gate; official checkpoint equivalence (A1) and commercial clearance (A3) unresolved | CE rtmw3d criteria + amendment 1 | open (paused) |
| D-30 | Model lab (day 2) | MediaPipe Hand handedness is the model's label (unmirrored input assumed); two hands with the same label are marked uncertain | anatomy.ts | limitation |
| D-31 | Model lab (day 3) | One orchestration demo run (neck rotation, after three earlier runs, low free RAM) hit the 280 s timeout; it completed normally on retry. Possibly the same as D-28; cause unknown | CE movement-intelligence-v1-day1 (day 3 section) | open (unexplained) |
| D-32 | Dev machine | The full experimental test suite stalled for 2 h with 0.5 GB free RAM, at default test concurrency. Every file passes alone, and the full suite passes with `--test-concurrency=2` | day 3 regression run | open (workaround: limit concurrency) |
| D-33 | Model lab (day 4B; narrowed day 4C) | Day 4C: MoveNet now runs on a crop around the primary pose and is associated by the Phase 4 torso-anchor check. On the side squat: 7 same, 3 ambiguous, 5 insufficient (the far-side anchors are not visible side-on); only "same" observations take part in arbitration. Original day 4B entry: subject association is conservative. Full-frame verification models (MoveNet) have no continuity link to the primary person, so they are "unknown-subject" and never confirm or contradict. In practice only crop-associated hand and face points can take part in arbitration. Side squat: 13 of 13 MoveNet observations rejected as unknown-subject | day 4B run, `day4b-squat-side.json` | limitation |
| D-34 | Model lab (day 4B) | The arbitration tolerance values (0.5 %, 1 %, 2 % of the image diagonal) are experimental sensitivity settings and not validated | `orchestrator.ts` `toleranceDiag` | limitation |
| D-35 | Model lab (day 4C) | MoveNet (COCO) joints map to MediaPipe identifiers only approximately (day 2), so arbitration records their distance as support but they can never confirm or contradict MediaPipe points. Meaningful confirmation would need a validated per-joint correspondence | `test/model-orchestrator.test.ts` (day 4C); side squat: 122 approximate support entries | limitation |
| D-36 | Model lab (day 4C) | Association reuses the Phase 4 limits (shoulders 0.3, hips 0.45 torso lengths; score 0.5). They were not re-validated for crop-based association. A same-sized second person overlapping the patient may still pass (as D-02). The composited multi-person run was not done | `association.ts` | limitation |
| D-37 | Model lab (day 4D) | MediaPipe vs MoveNet 2D angle disagreement on 7 associated frames (side squat, s001, desktop): knee flexion (near leg) median 5.3°, max 18.6°; elbow flexion median 5.5°, max 14.9°; torso inclination median 2.4°, max 17.5°. This is disagreement, not accuracy. Landmark definitions are approximate, and torso, knee and elbow measurements use association anchors (flagged on each record). Far-side measurements were skipped (primary uncertain); shoulder inclination needs a front view. One recording; the composited multi-person run was still not done | `measure-compare.ts`, `day4d-squat-side.json` | open (experimental evidence only) |
