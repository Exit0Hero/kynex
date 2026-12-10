# Phase 7 results: mobile performance, inference and tracking reliability (10 Dec 2026)

**Machine for every number here:** the 2-core development sandbox, no GPU (Chrome uses SwiftShader software WebGL),
headless Chrome, development videos fed as the fake camera. These are **DESKTOP INTEGRATION** results (plus UNIT /
SIMULATED tests). **There are no physical-smartphone results**; every phone target is **PENDING** until the owner runs
the workflow in `HANDOVER-phase7.md`. A 390 px viewport screenshot is a phone-*sized* viewport, not a phone test.
Inputs: `pose_1` dance (576×576), `pose_squats` 720p (Chrome delivers 720×960 at 10 fps), `asl_hand` close-up
(360×628), all from Google's tfjs-models test data at `c731b9eb`. No held-out validation or test data was used.
Criteria were frozen before any code: `CRITERIA.md` (M1–M13, P7.7 protocol).

## Verdicts (final engine code unless stated)

| ID | Criterion | Result | Verdict |
|---|---|---|---|
| M1 | Profile before optimising | `runs/profile7-baseline` (7 tests × 3 inputs, per-stage median/p90/p95/p99) taken on the Phase 7 instrumentation before any optimisation; bottleneck = primary inference (58–74 ms median) and regional result age (340–390 ms), Lab overhead ≈1 ms/frame | **MET** |
| M2 | Close-up hands ≥90% observed (hands mode) | Harness samples (0.5 s): **100%, 87.5%** on the final code; 100% and 92.5% on the commit before. In-app per-frame counter: 86.1% (final profile, taken before the no-body drawing fix; that counter skips no-body frames). Phase 6: 26% (in-app), 52–65% on the harness | **NOT MET** (87.5–100% across runs; not reliably ≥90%) |
| M3 | Full-body hands better than Phase 6 | Squat 720p extended: harness 95% vs Phase 6 75% (same round); in-app 61% (stale 37%) vs Phase 6's quoted 58%. Hands mode: in-app 86%, harness 82–95% vs Phase 6 85% | **MET** (narrowly on the in-app extended counter) |
| M4 | Regional age at use | Median 190–205 ms (hands mode), 300–336 ms (extended) vs 340–390 ms at baseline | **Improved; ≤100 ms NOT MET** |
| M5 | Extended ≥85% of core fps (dance and squat); primary p95 degradation ≤15% | Final code: dance 94% (harness) / 97% (in-app), squat 97% / 99%. Inference p95, extended vs core (in-app): dance +12%, squat +8%. **Adverse:** the previous commit's harness round had dance at 84%; try2 had +27–28%; the close-up clip in extended mode is 75% of core fps with +45% p95 in the final in-app run (it was 99% on the harness) | **MET on dance/squat in the final runs; not robust** (one in-app run + one harness round on the final code; close-up extended fails) |
| M6 | Capture-to-render p95 ≤150 ms | Final: 90–112 ms (dance, squat, all modes), 112–130 ms (close-up) | **MET (desktop)** |
| M7 | View gating | No named view below smoothed confidence 0.5, "view uncertain" chip and panel row, no "ready" for view-dependent measurements; regression (view-independent measurements withheld) found and fixed; 4 unit tests + screenshots | **MET** |
| M8 | No fabricated observations | Tracking never creates points; no-body frames draw only regional models' own points (test asserts zero pose points); stale points labelled | **MET (unit + integration)** |
| M9 | Identity | Credible-body reach check, continuity attach, two-person synthetic tests: 0 hands attached to another person. The crossing-hands recorded set was **not re-run** in Phase 7 | **PARTIAL** |
| M10 | Recording compatibility and quota | gzip frames (lossless, 5.6 MB → 0.2 MB on 1,500 synthetic frames); v1/v2 decode tests pass; quota/error message with JSON download; 42 recordings saved without error in the stability run. Phase 5/6 recordings opened in integration in Phase 6 only | **MET (unit); integration of old recordings not repeated** |
| M11 | Build hygiene | `check-dist` runs inside `build`; dist excludes `zz-*`, benchmark-only models, secrets patterns; licence record shipped | **MET** |
| M12 | ≥30 min stability | 32.6 min, 21 cycles, 0 page errors, 0 unexpected console errors; GC'd heap 18.7 → 20.2 MB (range 16.4–20.3); second-half slope +0.86 MB / 10 min. Worker crash recovery defect found and fixed | **MET (desktop)**, small upward slope noted |
| M13 | Tests | see `HANDOVER-phase7.md` §Tests | see handover |

Failed or disabled experiments (kept with evidence, all OFF):
- **P7.6 attempt 2, regional duty cap** (`dutyBudget`, default 0): squat hand availability 85% → 33% while p95 was still +31% (`runs/profile7-try3`). Disabled.
- **P7.7 regional-assisted wrist checking**: both attempts FAIL the registered protocol (`p7-7-recovery.md`): squat acceptance 25.0% / 43.3% vs guard 78.3% but false rejections 4.0% (limit 2%) and 30–40 identity mismatches; dance: false rejections 12.7%, 370/1800 mismatches. Never wired into the app.
- **GPU delegate for regional models on this machine**: SwiftShader is 4–7× slower (hand 197 ms, face 683 ms, pose 238 ms vs ≈60 ms CPU). The `auto` delegate probe keeps the faster one; real GPU benefit is **unverified** (needs a phone).

## A/B/C/D comparison (§20)

Same machine, same inputs, same external measurement (`bench/lab/compare7.mjs`: `window.__labStats` sampled every 0.5 s for 20 s after 10 s warm-up, plus JS heap) against each version served by its own local app: **B = Phase 5** (`44a9249`), **C = Phase 6** (`61ae49f`), **D = Phase 7**. **A (original engine)**: the original `lib/motion` engine has no Movement Lab, so it cannot be measured the same way; not applicable. Phase 5 has core mode only. "Latency" is inference start → screen (the measure all versions expose); capture-to-render exists only in Phase 7 (see the profile tables). P5's "unique detected" counts pose identifiers differently (33 regardless of visibility). Sampling: 40 samples per cell, one run per round; the shared 2-core CPU makes ±1 fps noise normal.

### Round 2 (final engine code, after `795ecb5`)

| Input | Version | Mode | fps mean (p10) | % of same-version core | inference-start→screen med / p95 ms | Lab ms/frame | unique detected med (max) | hand observed | face observed | heap max MB |
|---|---|---|---|---|---|---|---|---|---|---|
| dance | P5 | core | 15.2 (14.5) |  | 58 / 66 | 0.62 | 33 (33) | n/a | n/a | 42 |
| dance | P6 | core | 14.6 (14) |  | 58 / 63 | 0.88 | 33 (33) | 0% | 0% | 63 |
| dance | P6 | extended | 12.1 (11) | 83% | 74 / 98 | 2.49 | 33 (52) | 0% | 30% | 69 |
| dance | P6 | hands | 12.9 (11.5) | 89% | 62 / 103 | 1.85 | 33 (33) | 0% | 0% | 66 |
| dance | P7 | core | 14.2 (13.5) |  | 58 / 73 | 0.89 | 33 (33) | 0% | 0% | 65 |
| dance | P7 | extended | 13.3 (13) | 94% | 60 / 74 | 1.88 | 33 (52) | 0% | 18% | 66 |
| dance | P7 | hands | 13.6 (12.5) | 96% | 62 / 88 | 1.31 | 33 (33) | 0% | 0% | 69 |
| squat720 | P5 | core | 10.3 (10) |  | 64 / 68 | 0.38 | 33 (33) | n/a | n/a | 41 |
| squat720 | P6 | core | 10.2 (10) |  | 65 / 71 | 0.75 | 33 (33) | 0% | 0% | 56 |
| squat720 | P6 | extended | 9.6 (9) | 94% | 77 / 115 | 3.96 | 85 (86) | 75% | 80% | 65 |
| squat720 | P6 | hands | 9.7 (9) | 95% | 69 / 98 | 2.49 | 67 (67) | 85% | 0% | 65 |
| squat720 | P7 | core | 10.3 (10) |  | 66 / 77 | 0.81 | 33 (33) | 0% | 0% | 59 |
| squat720 | P7 | extended | 10.0 (9.5) | 97% | 69 / 96 | 2.26 | 86 (86) | 95% | 95% | 66 |
| squat720 | P7 | hands | 9.9 (9) | 96% | 68 / 93 | 1.27 | 50 (67) | 82% | 0% | 67 |
| hand | P5 | core | 13.7 (11) |  | 59 / 97 | 0.54 | 33 (33) | n/a | n/a | 43 |
| hand | P6 | core | 14.2 (13) |  | 57 / 91 | 0.92 | 18 (32) | 0% | 0% | 58 |
| hand | P6 | extended | 13.0 (11) | 92% | 66 / 100 | 2.09 | 37 (50) | 52% | 0% | 62 |
| hand | P6 | hands | 13.5 (11.5) | 95% | 56 / 94 | 1.73 | 37 (48) | 65% | 0% | 61 |
| hand | P7 | core | 13.2 (12) |  | 58 / 98 | 0.87 | 19 (32) | 0% | 0% | 63 |
| hand | P7 | extended | 13.1 (12) | 99% | 67 / 98 | 1.74 | 37 (45) | 60% | 0% | 64 |
| hand | P7 | hands | 11.2 (9.5) | 85% | 83 / 96 | 1.58 | 39 (49) | 92% | 0% | 66 |
Close-up, hands mode, two more runs on the final head (after the no-body drawing fix, `compare7-final-hand/`): run 1 100% observed at 12.9 fps (core 14.6); run 2 87.5% at 12.3 fps (core 13.8).

### Round 1 (commit `6f85afd`, before the credible-body size-skip fix)

| Input | Version | Mode | fps mean (p10) | % of same-version core | inference-start→screen med / p95 ms | Lab ms/frame | unique detected med (max) | hand observed | face observed | heap max MB |
|---|---|---|---|---|---|---|---|---|---|---|
| dance | P5 | core | 13.3 (12.5) |  | 67 / 82 | 0.85 | 33 (33) | n/a | n/a | 44 |
| dance | P6 | core | 14.6 (14) |  | 59 / 65 | 0.99 | 33 (33) | 0% | 0% | 63 |
| dance | P6 | extended | 12.2 (10.5) | 84% | 65 / 101 | 2.81 | 33 (52) | 0% | 20% | 71 |
| dance | P6 | hands | 12.7 (11) | 87% | 63 / 102 | 2.10 | 33 (33) | 0% | 0% | 65 |
| dance | P7 | core | 14.2 (13) |  | 58 / 75 | 0.93 | 33 (33) | 0% | 0% | 62 |
| dance | P7 | extended | 11.9 (10) | 84% | 63 / 106 | 2.18 | 33 (52) | 0% | 25% | 70 |
| dance | P7 | hands | 11.8 (11) | 84% | 67 / 90 | 1.50 | 33 (33) | 0% | 0% | 65 |
| squat720 | P5 | core | 10.0 (9.5) |  | 74 / 92 | 0.63 | 33 (33) | n/a | n/a | 40 |
| squat720 | P6 | core | 10.0 (9.5) |  | 72 / 85 | 1.23 | 33 (33) | 0% | 0% | 60 |
| squat720 | P6 | extended | 9.6 (8.5) | 96% | 70 / 95 | 3.72 | 86 (86) | 82% | 85% | 60 |
| squat720 | P6 | hands | 9.9 (9) | 99% | 67 / 80 | 2.91 | 67 (67) | 85% | 0% | 67 |
| squat720 | P7 | core | 10.2 (10) |  | 66 / 75 | 0.77 | 33 (33) | 0% | 0% | 59 |
| squat720 | P7 | extended | 8.9 (7.5) | 87% | 76 / 116 | 3.30 | 86 (86) | 92% | 88% | 67 |
| squat720 | P7 | hands | 9.6 (9) | 93% | 68 / 109 | 1.71 | 50 (67) | 95% | 0% | 67 |
| hand | P5 | core | 12.0 (11) |  | 68 / 104 | 0.76 | 33 (33) | n/a | n/a | 43 |
| hand | P6 | core | 11.7 (9.5) |  | 66 / 109 | 1.10 | 18 (32) | 0% | 0% | 60 |
| hand | P6 | extended | 12.7 (11) | 108% | 65 / 101 | 2.21 | 37 (50) | 65% | 0% | 62 |
| hand | P6 | hands | 12.5 (11.5) | 107% | 64 / 100 | 2.22 | 36 (50) | 52% | 0% | 62 |
| hand | P7 | core | 13.6 (12.5) |  | 58 / 94 | 0.94 | 20 (31) | 0% | 0% | 59 |
| hand | P7 | extended | 11.5 (10.5) | 84% | 64 / 108 | 1.83 | 23 (50) | 40% | 0% | 63 |
| hand | P7 | hands | 10.4 (9) | 76% | 72 / 125 | 2.02 | 38 (48) | 80% | 0% | 66 |
## Profiling report (P7.1, in-app benchmark runner, `kynex-lab-benchmark/1`)

Each test runs 20 s after a 1.5 s restart; values are median/p90/p95/p99 in ms unless stated. "Long tasks ms/s" is
main-thread long-task time per second of test. In the **baseline**, the verification and recording rows' long-task
numbers are inflated by a double-registered observer (fixed in `af38292`). `verify` is the synchronous main-thread
part of MoveNet verification only; its full cost shows in fps and primary-inference p95. Recording overhead per frame
(`record push`) is ≤0.1 ms p99; saving (gzip + IndexedDB) took 0.3–1.0 s for 6 s recordings in the stability run.

### Baseline (before optimising; Phase 7 instrumentation on the Phase 6 behaviour)

**profile7-baseline · dance** (wall 206 s, stopped=False)

| Test | fps (p10) | primary infer med/p90/p95/p99 ms | capture→render med/p90/p95/p99 | verify med/p95/p99 | Lab onFrame med/p95/p99 | overlay med/p95/p99 | record push med/p95/p99 | UI render med/p95/p99 | hand infer med/p90/p95/p99 | hand age at use med/p90/p95/p99 | face infer | face age | hand observed | measurement avail. | long tasks ms/s | heap MB/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| primary-only | 13.6 (10.6) | 59/73/83/101 | 79/98/108/128 | 0.0/0.0/0.1 | 0.6/1.0/4.9 | 0.2/0.3/0.6 | – | 4.8/8.1/10.3 | – | – | – | – | – | 98% | 885 | None |
| full-body | 13 (10.2) | 62/75/81/89 | 80/97/103/118 | 0.0/0.0/0.1 | 0.9/1.5/4.1 | 0.2/0.3/0.4 | – | 5.1/8.8/11.6 | – | – | – | – | – | 98% | 875 | None |
| extended | 12.7 (10.1) | 63/81/90/114 | 83/104/116/140 | 0.0/0.0/0.0 | 0.9/4.3/6.3 | 0.3/0.4/1.7 | – | 4.9/8.7/9.1 | 151/213/257/347 | – | 29/49/50/50 | 313/454/478/498 | 0% | 97% | 882 | None |
| hands | 12.2 (9.7) | 66/87/98/110 | 86/105/123/130 | 0.0/0.0/0.0 | 1.0/5.0/7.1 | 0.2/0.4/2.2 | – | 4.5/8.1/10.8 | 153/228/264/291 | – | – | – | 0% | 98% | 892 | None |
| face | 14.2 (11.1) | 58/70/74/87 | 79/93/100/116 | 0.0/0.0/0.1 | 0.9/3.5/5.2 | 0.2/0.3/0.4 | – | 4.3/7.9/12.7 | – | – | 29/45/48/57 | 202/288/299/314 | – | 97% | 895 | None |
| verification | 14.4 (12.4) | 58/63/68/83 | 80/91/94/104 | 0.0/0.1/0.3 | 0.7/1.3/3.6 | 0.2/0.3/0.6 | – | 4.7/6.3/8.6 | – | – | – | – | – | 61% | 1769 | None |
| recording | 13.4 (11.5) | 59/64/66/77 | 75/91/92/95 | 0.0/0.0/0.1 | 0.8/1.1/2.3 | 0.2/0.3/0.3 | 0.0/0.0/0.1 | 4.5/5.8/8.8 | – | – | – | – | – | 98% | 2580 | None |

**profile7-baseline · squat720** (wall 203 s, stopped=False)

| Test | fps (p10) | primary infer med/p90/p95/p99 ms | capture→render med/p90/p95/p99 | verify med/p95/p99 | Lab onFrame med/p95/p99 | overlay med/p95/p99 | record push med/p95/p99 | UI render med/p95/p99 | hand infer med/p90/p95/p99 | hand age at use med/p90/p95/p99 | face infer | face age | hand observed | measurement avail. | long tasks ms/s | heap MB/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| primary-only | 10 (9) | 66/72/77/87 | 77/88/94/110 | 0.0/0.0/0.0 | 0.7/1.1/2.4 | 0.2/0.3/0.4 | – | 4.8/5.7/6.9 | – | – | – | – | – | 94% | 702 | None |
| full-body | 10 (8.8) | 70/80/84/102 | 79/94/102/129 | 0.0/0.0/0.1 | 0.9/1.3/2.8 | 0.2/0.4/0.9 | – | 5.1/7.8/10.1 | – | – | – | – | – | 96% | 734 | None |
| extended | 9.8 (7.7) | 73/86/93/119 | 84/104/114/159 | 0.0/0.0/0.1 | 1.0/4.9/6.2 | 0.3/0.5/2.0 | – | 4.6/7.9/10.5 | 157/232/340/340 | 387/487/489/497 | 38/52/52/52 | 323/486/497/498 | 15% | 94% | 760 | None |
| hands | 10.1 (7.9) | 65/89/104/110 | 75/106/118/142 | 0.0/0.0/0.0 | 0.9/4.1/5.1 | 0.2/0.3/0.9 | – | 4.2/7.6/10.2 | 174/255/281/282 | 382/488/495/499 | – | – | 29% | 94% | 712 | None |
| face | 10 (8.4) | 74/87/91/107 | 85/103/112/134 | 0.0/0.0/0.1 | 1.0/4.4/7.2 | 0.2/0.4/3.6 | – | 4.5/7.9/12.5 | – | – | 37/49/55/57 | 282/390/455/488 | – | 92% | 785 | None |
| verification | 9.9 (8.2) | 66/73/82/93 | 76/90/96/109 | 0.0/0.1/0.1 | 0.8/1.2/2.6 | 0.2/0.3/1.0 | – | 4.8/7.5/13.6 | – | – | – | – | – | 84% | 1404 | None |
| recording | 10 (9.3) | 65/71/77/92 | 74/81/88/112 | 0.0/0.0/0.1 | 0.8/1.1/1.6 | 0.2/0.3/0.3 | 0.0/0.0/0.1 | 4.4/4.9/6.0 | – | – | – | – | – | 96% | 2088 | None |

**profile7-baseline · hand** (wall 203 s, stopped=False)

| Test | fps (p10) | primary infer med/p90/p95/p99 ms | capture→render med/p90/p95/p99 | verify med/p95/p99 | Lab onFrame med/p95/p99 | overlay med/p95/p99 | record push med/p95/p99 | UI render med/p95/p99 | hand infer med/p90/p95/p99 | hand age at use med/p90/p95/p99 | face infer | face age | hand observed | measurement avail. | long tasks ms/s | heap MB/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| primary-only | 13.4 (8.8) | 59/96/101/116 | 82/109/122/132 | 0.0/0.0/0.1 | 0.6/1.1/9.0 | 0.1/0.3/1.0 | – | 5.0/6.2/7.8 | – | – | – | – | – | 0% | 832 | None |
| full-body | 11.6 (6.9) | 67/111/138/171 | 93/126/133/139 | 0.0/0.0/0.1 | 0.8/1.6/2.4 | 0.2/0.4/0.4 | – | 5.5/8.5/13.0 | – | – | – | – | – | 0% | 854 | None |
| extended | 9 (5.8) | 92/158/161/174 | 113/136/161/200 | 0.0/0.0/0.1 | 0.8/2.5/4.3 | 0.2/0.3/0.4 | – | 4.6/8.2/10.5 | 69/100/100/100 | 350/468/492/492 | 6/20/20/20 | – | 13% | 1% | 890 | None |
| hands | 12.8 (8.2) | 61/97/100/164 | 89/120/126/137 | 0.0/0.0/0.1 | 0.8/2.5/3.6 | 0.2/0.2/0.3 | – | 4.4/6.0/10.3 | 65/96/110/143 | 344/476/493/500 | – | – | 32% | 1% | 868 | None |
| face | 13.9 (9.7) | 57/91/94/100 | 78/104/112/120 | 0.0/0.0/0.0 | 0.8/2.3/6.5 | 0.1/0.3/0.4 | – | 4.4/5.4/7.5 | – | – | 9/32/36/36 | – | – | 0% | 847 | None |
| verification | 13.7 (9.2) | 57/91/95/107 | 80/109/126/132 | 0.0/0.1/0.1 | 0.7/1.2/1.7 | 0.1/0.3/0.3 | – | 4.8/5.9/7.5 | – | – | – | – | – | 0% | 1711 | None |
| recording | 13.8 (10.4) | 57/81/93/102 | 76/97/117/129 | 0.0/0.0/0.1 | 0.7/1.1/2.9 | 0.1/0.3/0.4 | 0.0/0.0/0.1 | 4.5/5.6/9.1 | – | – | – | – | – | 0% | 2566 | None |

### Final (final engine code, before the no-body drawing fix, which affects only frames without a detected body)

**profile7-final · dance** (wall 206 s, stopped=False)

| Test | fps (p10) | primary infer med/p90/p95/p99 ms | capture→render med/p90/p95/p99 | verify med/p95/p99 | Lab onFrame med/p95/p99 | overlay med/p95/p99 | record push med/p95/p99 | UI render med/p95/p99 | hand infer med/p90/p95/p99 | hand age at use med/p90/p95/p99 | face infer | face age | hand observed | measurement avail. | long tasks ms/s | heap MB/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| primary-only | 14.6 (11.7) | 57/65/68/86 | 77/91/97/115 | 0.0/0.0/0.1 | 0.6/1.2/3.1 | 0.2/0.3/0.6 | – | 5.1/7.0/9.1 | – | – | – | – | – | 98% | 864 | None |
| full-body | 14.8 (11.2) | 57/63/68/76 | 74/91/94/102 | 0.0/0.0/0.0 | 0.7/1.1/6.3 | 0.2/0.3/0.8 | – | 5.3/6.2/8.4 | – | – | – | – | – | 97% | 862 | None |
| extended | 14.2 (10.6) | 57/66/76/101 | 76/93/102/121 | 0.0/0.0/0.0 | 0.7/3.4/7.3 | 0.2/0.3/1.2 | – | 4.3/8.5/13.5 | 146/188/197/265 | – | 28/39/50/52 | 290/433/450/498 | 0% | 98% | 865 | None |
| hands | 13.9 (10.8) | 58/68/79/87 | 78/93/99/114 | 0.0/0.0/0.0 | 0.7/2.6/3.1 | 0.2/0.3/0.5 | – | 4.3/6.8/7.9 | 37/56/62/74 | – | – | – | 0% | 97% | 865 | None |
| face | 12.6 (9.7) | 61/74/79/95 | 81/96/104/113 | 0.0/0.0/0.0 | 0.9/3.2/4.0 | 0.2/0.3/0.4 | – | 4.5/9.0/12.5 | – | – | 31/46/50/75 | 226/323/342/358 | – | 97% | 831 | None |
| verification | 14.1 (10.4) | 57/68/74/92 | 76/92/99/107 | 0.0/0.1/0.2 | 0.6/0.9/1.7 | 0.1/0.2/0.4 | – | 4.9/8.2/10.0 | – | – | – | – | – | 70% | 851 | None |
| recording | 14.6 (10.8) | 56/69/74/95 | 76/92/95/122 | 0.0/0.0/0.1 | 0.6/0.8/3.1 | 0.1/0.2/0.4 | 0.0/0.0/0.1 | 4.5/7.1/8.0 | – | – | – | – | – | 98% | 868 | None |

**profile7-final · squat720** (wall 204 s, stopped=False)

| Test | fps (p10) | primary infer med/p90/p95/p99 ms | capture→render med/p90/p95/p99 | verify med/p95/p99 | Lab onFrame med/p95/p99 | overlay med/p95/p99 | record push med/p95/p99 | UI render med/p95/p99 | hand infer med/p90/p95/p99 | hand age at use med/p90/p95/p99 | face infer | face age | hand observed | measurement avail. | long tasks ms/s | heap MB/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| primary-only | 10 (9.1) | 62/74/79/97 | 74/84/90/122 | 0.0/0.0/0.0 | 0.5/0.9/1.5 | 0.2/0.3/0.6 | – | 4.9/7.3/9.9 | – | – | – | – | – | 94% | 668 | None |
| full-body | 10 (9.1) | 64/74/79/84 | 74/86/91/96 | 0.0/0.0/0.0 | 0.7/1.3/3.2 | 0.2/0.3/0.7 | – | 5.2/7.0/9.4 | – | – | – | – | – | 96% | 687 | None |
| extended | 9.9 (8.7) | 63/73/85/105 | 72/88/112/155 | 0.0/0.0/0.0 | 0.9/4.6/5.8 | 0.2/0.3/0.8 | – | 4.2/7.8/9.7 | 128/174/187/518 | 301/474/487/499 | 27/32/43/46 | 303/480/496/499 | 61% | 94% | 677 | None |
| hands | 10 (8.3) | 63/79/88/109 | 73/91/100/118 | 0.0/0.0/0.0 | 0.8/3.9/5.1 | 0.2/0.3/1.1 | – | 4.3/7.2/8.0 | 82/102/121/145 | 200/290/305/348 | – | – | 86% | 94% | 682 | None |
| face | 10 (9) | 63/73/75/81 | 71/83/86/94 | 0.0/0.0/0.0 | 0.8/2.3/2.8 | 0.2/0.3/0.4 | – | 4.4/6.2/8.4 | – | – | 26/36/43/52 | 174/195/203/276 | – | 92% | 669 | None |
| verification | 10 (9.3) | 62/69/76/85 | 68/76/83/92 | 0.0/0.1/0.3 | 0.7/1.2/2.9 | 0.2/0.3/0.4 | – | 4.7/7.4/9.5 | – | – | – | – | – | 92% | 662 | None |
| recording | 10 (9.5) | 62/68/74/81 | 70/77/82/89 | 0.0/0.0/0.0 | 0.7/1.1/2.9 | 0.2/0.3/0.4 | 0.0/0.0/0.1 | 4.5/5.2/7.5 | – | – | – | – | – | 96% | 657 | None |

**profile7-final · hand** (wall 205 s, stopped=False)

| Test | fps (p10) | primary infer med/p90/p95/p99 ms | capture→render med/p90/p95/p99 | verify med/p95/p99 | Lab onFrame med/p95/p99 | overlay med/p95/p99 | record push med/p95/p99 | UI render med/p95/p99 | hand infer med/p90/p95/p99 | hand age at use med/p90/p95/p99 | face infer | face age | hand observed | measurement avail. | long tasks ms/s | heap MB/min |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| primary-only | 13.4 (9.3) | 57/92/93/99 | 76/102/112/124 | 0.0/0.0/0.1 | 0.6/1.0/2.5 | 0.1/0.3/0.4 | – | 5.2/6.7/8.6 | – | – | – | – | – | 0% | 850 | None |
| full-body | 10.2 (7.3) | 78/107/143/156 | 95/118/121/133 | 0.0/0.0/0.0 | 0.7/1.0/1.7 | 0.1/0.3/0.3 | – | 5.4/8.6/9.0 | – | – | – | – | – | 0% | 851 | None |
| extended | 10.1 (7.4) | 79/117/136/149 | 95/118/130/167 | 0.0/0.0/0.0 | 0.9/2.5/3.4 | 0.2/0.3/0.4 | – | 4.8/8.5/10.2 | 38/71/123/123 | 316/474/487/495 | 10/20/20/20 | – | 23% | 0% | 855 | None |
| hands | 13.7 (9.8) | 56/85/92/114 | 77/98/104/134 | 0.0/0.0/0.0 | 1.1/2.6/4.2 | 0.1/0.3/0.3 | – | 4.5/7.6/8.1 | 34/53/55/73 | 191/259/279/312 | – | – | 86% | 0% | 822 | None |
| face | 13.5 (9.2) | 57/90/94/104 | 81/107/125/134 | 0.0/0.0/0.0 | 0.7/2.2/2.9 | 0.1/0.3/0.4 | – | 4.5/5.7/7.9 | – | – | 7/27/33/43 | – | – | 0% | 838 | None |
| verification | 13 (8.9) | 60/90/100/114 | 87/105/115/122 | 0.0/0.1/0.2 | 0.7/1.7/3.0 | 0.1/0.3/0.5 | – | 5.0/7.6/10.0 | – | – | – | – | – | 0% | 848 | None |
| recording | 13.5 (9) | 58/91/97/116 | 80/99/117/127 | 0.0/0.0/0.1 | 0.6/1.1/2.0 | 0.1/0.2/0.3 | 0.0/0.0/0.1 | 4.7/7.6/8.9 | – | – | – | – | – | 0% | 846 | None |

### Bottlenecks found (and what was done)
1. **Primary inference** (58–74 ms median on this CPU) bounds the frame rate; Lab analysis, fusion, overlay and 3D are ≈1–2 ms together. Nothing in the Lab is worth optimising before inference.
2. **Regional results were 340–390 ms old at use**: dispatch waited for the next camera frame and crops were positioned from an old pose. Fix: VIDEO-mode full-frame hand tracking (28 vs 58 ms per call offline, 325/325 detected), pipelined dispatch on each result plus a timer when only the interval limits, dispatch-time freshness for tracking. Age at use is now 190–205 ms (hands) / 300–336 ms (extended).
3. **The Phase 6 protection signal never fired**: it watched the camera frame gap, which the camera pins. Protection now uses the primary model's own inference times (30-frame windows, baseline = minimum window p95, 15% slack), with the mode's essential model capped at 2× back-off.
4. **Wasted regional work on subjects too small to use** (dance clip): skipped by the same size rules that would discard the result, only when a credible body predicts the size.

## Files
- `CRITERIA.md`: frozen criteria and P7.7 protocol.
- `runs/profile7-{baseline,try1,try2,try3,final}/`: in-app benchmark JSON (+ diagnostics exports and panel screenshots for `final`).
- `compare7-round1/`, `compare7-round2/`, `compare7-final-hand/`: A/B/C/D harness output.
- `stability/stability.json`, `stability/permission-denied.png`: the 32.6-minute desktop run.
- `p7-7-recovery.md`: P7.7 evaluation.
