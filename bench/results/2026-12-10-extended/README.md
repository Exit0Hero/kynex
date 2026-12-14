# Phase 6 results: extended anatomical tracking (10 Dec 2026)

Criteria were frozen first (CRITERIA.md, commit 4867a63). Evidence tiers: UNIT/SIMULATED, INTEGRATION (real app in
headless Chrome on the 2-core sandbox CPU, CPU delegate, development videos as the fake camera), RECORDED VIDEO
(model outputs on development clips; no ground truth). Nothing here is PHYSICAL (no phone) or CLINICAL.

| ID | Result | Verdict |
|---|---|---|
| X1 schema | 130 unique identifiers: 86 detectable by a model (33 pose model; 53 only by the hand / face models), 27 derived, 17 estimated; 17 identifiers have more than one source (merged, counted once); 0 duplicates (unit test) | met |
| X2 regional models execute | MediaPipe Hand and Face Landmarker run in the app's regional worker (load 0.2-0.9 s; hand 31-210 ms, face 26-38 ms median per dispatch depending on crops and load); RTMW and Holistic NOT executed (assets unreachable) | met for hand + face; RTMW / Holistic not executed |
| X3 hand vs Google reference (asl_hand) | detected on 325/325 frames; median distance 1.7% of hand size, p95 4.4% | met (agreement, not accuracy) |
| X4 primary protection | live Lab fps extended vs core, same input: dance 12.4 vs 13.1 (95%), earlier run 14.3 vs 15.2 (94%); squat 720p 7.2 vs 8.8 (82%), earlier run 7.3 vs 7.9 (92%). Offline worst case (regional dispatched whenever idle): primary inference median +2%, p95 +43% | fps part met on the dance clip, BORDERLINE on the squat clip (one of two runs below 85%); p95 part NOT met in the offline worst case; live p95 inference not measured |
| X5 fusion | squat clip (offline): hands attached on 74% / 92% of body frames, handedness label agreed with the pose side on 93% (after correcting the convention); dance clip hands found but below the 40 px size rule (suppressed, not shown); full-frame hand model found 0 hands on the dance clip vs 78-81% with pose crops; no averaging (unit-tested); regional observations expire at 500 ms; late results attach to the pose of their own frame (fix from the live demo) | met |
| X6 recording | v2 recordings carry extended observations; a Phase 5 (v1) recording imported into the Lab opened, played (20 analytics rows) and exported | met |
| X7 temporal | raw and filtered rates side by side (temporal.md): the >500 deg/s peaks are mostly genuine fast movement in the dance clip; some single-frame jitter at 30 fps; lower sampling under-reads; no timestamp artefacts | met |
| X8 tests | 514 tests pass (488 before + 26 new), 0 fail | met |
| X9 P6.13 | no new recovery candidate was evaluated (time spent on P6.1-P6.14); Phase 5 E1 stays "not a full pass"; extended observations were not tried in recovery | not attempted |

Live Lab demonstration (bench/lab/demo6.mjs, reports in live/):
- squat clip 720p, extended mode: 86 unique detected identifiers at once (27 pose + 40 hand + 19 face; 53 beyond the
  pose model) on the phone-sized viewport; 69-86 on desktop runs; a hand observed on 58% of 1/3-s samples.
- head mode: 47-52 unique (pose + 19 face anchors).
- dance clip: 33 (hands and face below the size rules at 576x576: suppressed, not shown).
- hand close-up (asl): the hand was observed on only 26% of samples live (vs 100% offline on full frames): crops
  positioned from an unreliable close-up pose; full-frame retry limited to every 2 s to protect the frame rate.
- phone viewport 390x844: no horizontal overflow.

Adverse results and fixes made during the phase (each from evidence):
1. Handedness convention was inverted (93% disagreement on the squat clip): corrected.
2. Live hand results matched against the current pose were rejected while moving: attach to the pose of the
   result's own frame.
3. 120 ms crop freshness skipped nearly all hand dispatches at the sandbox's 110-150 ms latency: 300 ms.
4. A per-dispatch full-frame fallback cut the dance-clip rate to 11.5 fps (alternating numHands rebuilt the graph):
   constant numHands, full frame only after 3 empty crops and at most every 2 s.
5. Live fake camera at 360x640 made squat hands 26-46 px (mostly suppressed by the size rule): the size rule behaves
   as designed; demonstration repeated at the clip's native 720x1280.
