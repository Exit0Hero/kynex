# Automatic camera restart: preserve completed work, require fresh readiness
Frozen before implementation; PR #60, base 6f101c7. No new model, tracking thresholds, placement rules, screens or measurement algorithms.

Source finding: useCamera builds a fresh SubjectContinuity on each start. A first lock is "acquired", not "reacquired", even when the same exercise tracker has already seen a previous camera stream. The existing pending reacquisition marker starts false. A quick stream restart can therefore join two separate observations into one exercise cycle, or keep the previous neutral calibration. Ordinary long gaps already drop unfinished cycles but do not establish fresh subject readiness.

Acceptance:
1. An uninterrupted initial start and normal subsequent frames are unchanged. Existing subject readiness and worker-fallback markers still work.
2. Every successful automatic restart requires existing fresh readiness, including short interruptions under TRACKING_GAP_MS. Missing frames, ambiguous acquisitions and rejected poses must not consume the marker. Exactly the first delivered measurement pose carries reacquired, then it clears.
3. Simulated mid-rep stream replacement: previously completed repetitions survive, an interrupted cycle cannot count across the boundary, and later valid repetitions count after the existing readiness/rest confirmation. Demonstrate this in both practice and placement-enabled mode; compare against the pre-fix unmarked stream.
4. No false positive from a marker alone, no new patient/test-account setting, no change to original engine or camera model. All automated gates and historical 288 replays must pass. Physical camera loss/recovery remains unverified.

Hold regression extension: a short new-stream gap also breaks an unfinished continuous hold; no joined hold duration or fabricated completed hold. Existing ordinary short frame-gap behavior stays unchanged.
Neck rotation coverage uses the previously approved synthetic movement and crop, with a short stream replacement mid-turn. Both torso and head-and-shoulders modes require a second neutral-baseline-ready event, preserve prior and later side-specific turns, and refuse the interrupted turn. These are integration regressions for the existing calibration rule, not new acceptance thresholds.

## Simulated evidence
- 8 focused tests, all passed. With a 250 ms camera-stream replacement during a simulated shoulder raise, the previous unmarked path produces 3 full reps (including the interrupted one); the new marked path produces 2 (both uninterrupted). Applies with and without prescribed placement.
- An unfinished single-leg-stance hold is closed as broken rather than carried over. An ordinary short observation gap retains the previous continuity behavior.
- Neck rotation, identical synthetic turns with torso and head-and-shoulders crop: unmarked restart -> one calibration, 3 full turns. Marked restart -> two calibrations, 2 full turns (one left and one right), no turn spanning the stream boundary.
- Existing geometry, range targets, camera model, patient/test-account gate and recording logic are untouched. Measurement marker uses a copied pose; display and raw pose diagnostics are not mutated.
- Previous checkpoint's completed synthetic run (6f101c7, 2160 sequences): precision 100%, recall 98.8%, zero false positives. This is generated landmark evidence, not physical accuracy or a new performance claim.
- Upstream connector comparison 0759b10..5547f3a (12 commits, 57 returned changed paths) contained no camera/motion/session-player changes; no unrelated upstream work imported.
- Local full package tests: 41 original, 1238 experimental, 538 web, 221 API passed (13 existing skips, zero test failures). The pnpm API launcher is blocked by sandbox IPC (EPERM on the tsx pipe); executing its identical test files via Node --import tsx passed. Production build passed; 21 benchmark tests passed.

Physical validation still pending: actual mid-count stream failure, prompt and readiness on a phone, preserved recording segments and saved report. Do not enable chest-up neck for real patients on the basis of these simulations.

Remaining automated gates: phase checks 144/144; identity check 288/288 against previous checkout; bench and web typechecks clean; generated API unchanged; high-severity audit passed (3 moderate findings, no dependency changes).
