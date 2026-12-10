# Phase 7 acceptance criteria (frozen 10 Dec 2026, BEFORE any Phase 7 code)

Machine for all desktop results: the 2-core development sandbox (no GPU; Chrome falls back to SwiftShader software
WebGL), headless Chrome, development videos through the fake camera: pose_1 (576x576, 30 fps), pose_squats (720x1280
native, 10 fps file), asl_hand (360x628, 25 fps). Same inputs and machine for every A/B/C/D comparison. These are
DESKTOP INTEGRATION results; nothing here is a smartphone result. Physical-device targets are PENDING until the owner
runs the phone workflow.

| ID | Criterion | Target | Evidence tier |
|---|---|---|---|
| M1 | Profiling | per-stage timings (acquisition gap, primary inference, Lab analysis, fusion, proxies, overlay, 3D, chart, recording, regional crop / message / inference, capture-to-render, heap) with median / p90 / p95 / p99 for core, full, extended, hands, head, verification on/off, recording on/off, BEFORE optimising | integration |
| M2 | Close-up hand availability (asl, hands mode, live) | >= 90% of samples with an observed, attached, non-stale hand (Phase 6: 26%); model detection, attachment and measurement availability reported separately | integration |
| M3 | Full-body hand availability (squat 720p, extended, live) | higher than Phase 6 (58%) on the same input | integration |
| M4 | Regional observation age (live) | median age at use lower than Phase 6 on the same input; target <= 100 ms "where practical" (reported, not required) | integration |
| M5 | Primary protection | extended mode >= 85% of core fps on BOTH dance and squat (two runs each; the worse run counts); primary inference p95 degradation <= 15% (target) measured live from per-frame inference times | integration |
| M6 | Capture-to-render | p95 reported for core and extended; target <= 150 ms (reported) | integration |
| M7 | View gating | no positive "measuring" / named-view indicator when view confidence < 0.5 or required observations missing (unit + screenshot) | unit + integration |
| M8 | No fabricated observations | predicted / tracked crops never create observations; displayed predictions labelled estimated; ages preserved (unit tests) | unit |
| M9 | Identity | no increase in identity errors: hands attached to another person = 0 on the synthetic two-person tests; hand side flips in the crossing set not worse than Phase 6 | unit + recorded video |
| M10 | Recording | Phase 5 (v1) and Phase 6 (v2) recordings still load, play, export; quota errors handled with a message | unit + integration |
| M11 | Build hygiene | dist/ contains no zz-devdata or other development media, no local secrets; automated check in the build | build |
| M12 | Stability | >= 30 min desktop session with start/stop, camera switch, mode switches, worker interruption, recording: no crash; heap trend reported (no sustained growth) | integration |
| M13 | Tests | all 514 existing tests pass; new tests added | unit |

## P7.7 regional-assisted recovery: registered protocol (corrected baseline)

Question: can the hand model's wrist (an independent detector) catch wrong POSE wrists?
- Streams: the recorded Phase 6 offline runs where both pose and hand models ran on the same frames
  (bench/out/regional/squats-both-roi.json, pose1-both-roi.json). Same streams for baseline and candidate.
- Injection: on 10 seeded schedules, 10% of frames get a pose-wrist error (displacement 0.5-2.0 forearm lengths,
  random direction); the hand-model output is NOT modified (it is the independent evidence).
- Baseline B = the Phase 4/5 guard state of the art available on these streams without hands (frames flagged by
  JointJumpGuard adaptive on the wrist), measured on exactly these streams.
- Candidate R = flag the pose wrist as suspect when an attached hand's wrist (same-time result only, age <= 50 ms in
  the replay) is farther than 0.35 forearm lengths from it.
- Measures: injected-error acceptance (lower is better), false rejections on clean frames, flagged-frame share,
  identity errors (hand attached to the wrong side), processing overhead per frame.
- Pass: acceptance <= 50% of B's on the same streams AND false rejections <= 2% of clean frames AND no identity errors.
  Repetition precision / recall: NOT applicable on these streams (no wrist-driven rep exercise in the recorded
  data); reported as not measured. If R fails, it stays disabled. The Phase 5 E1 criterion stays "not a full pass".

Anti-loop: at most two attempts per item; failures keep their evidence and stay disabled.
