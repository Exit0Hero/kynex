# Camera intelligence work, 22-23 Dec 2026: summary

Branch `consolidate/camera-reconciliation-2026-12-19` (PR #60). `main` untouched. The GPU set-up limit (`7aecead`) is
kept as provisionally accepted and was not changed.

## Benchmark (95 Drive recordings, GPU delegate, patient path; counts against Claude-labelled counts, not human)

| model / variant | dev exact, \|err\| | val exact | negatives false reps | required-joint coverage, median (dev/val) | raw jitter median | phone ms/frame (PHYSICAL) | verdict |
|---|---|---|---|---|---|---|---|
| Full (live) | 7/10, 5 | 5/5 | 0 | 91 / 84 % | 0.0116 | 54 | **stays the only live model** |
| Heavy, raw | 7/10, 5 | 5/5 | 0 | 69 / 73 % | 0.0079 | 86 (11 fps) | failed phone criteria (22 Dec) |
| Heavy, calibrated visibility | 8/10, 4 | 5/5 | 0 | 91 / 94 % | 0.0091 | 86 | passes offline criteria; **offline use only** |
| Full + Heavy where Full is unsure | 7/10, 5 | 5/5 | 0 | 92 / 91 % | 0.0111 | ~89 (Heavy on 41 % of frames) | **rejected** |

Sources: `../2026-12-23-heavy-calibration`, `../2026-12-23-adaptive-full-heavy`, `../2026-12-22-heavy-phone`.

## Items of the 23 Dec assignment

| # | item | result | evidence |
|---|---|---|---|
| 1 | Heavy evaluation and calibration | Phone: fails (11 fps). Calibrated visibility restores coverage (49 → 87 % over all clips) and keeps a 22 % jitter advantage; passes all 5 frozen rules on dev + val; held-out lunges (5) worse | PHYSICAL, RECORDED VIDEO |
| 2 | Adaptive Full + Heavy | Rejected against frozen criteria: Heavy needed on 41 % of frames, no count gain | RECORDED VIDEO (simulation) |
| 3-4 | Repetition misses, refusals | All remaining dev/val misses are recordings off protocol; 26 clips never placed (chest-up neck framing, negatives, held-out feet at the picture edge). No engine change justified | RECORDED VIDEO |
| 5 | Face / Hand Landmarker | Not integrated: neck head points already 100 % seen; the neck failure is framing (hips cropped). No hand exercise is live | RECORDED VIDEO, quoted SIMULATED |
| 6 | 11 inactive exercises | No recordings exist; synthetic tests pass (7, 1 skipped by owner decision); squat variants checked on real squats as a proxy. Matrix of what each needs | SIMULATED, RECORDED VIDEO proxy |
| 7 | Event annotation | Local tool, guide, pack/merge/agreement tools, 5 tests; checked in a browser with a synthetic video | UNIT, INTEGRATION |
| 8 | Session persistence, recovery, PDF | Saving, retries, resume and PDF all work; tests 522 + 221 pass, 0 fail. Three design limits found (reps of an unfinished exercise not kept; unsent result lives only in the tab; tap fallback after camera loss) | UNIT, INTEGRATION, SOURCE (`SESSION-CHECK.md`) |

## Owner decisions that would move the numbers
1. Neck exercises: accept a head-and-shoulders view? Investigated the same day (`../2026-12-23-neck-head-framing`): all 11
   chest-up clips then start, but off-protocol movements in these stock clips produce false reps; not enabled. Needs
   real recordings of the app's neck exercises.
2. Start foot room 0.90: three held-out squat clips never start because the feet are at 0.91-0.95 of the picture height
   (reported only; not tuned on held-out data).
3. Human annotators for the event labels (the tool is ready; 95 clips in a shuffled pack).

## What needs a physical test (only after the above)
- New recordings of the 11 inactive exercises (3 correct + 1 wrong each), phone placed as a patient would.
- Any neck framing change, on the phone.
- GPU set-up fallback: so far confirmed only by unit tests, because no hang happened on the phone.
