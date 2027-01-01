# Picture mix-up in the extraction tools: audit and corrected scorecard (1 Jan 2027). INTERIM: some re-runs are open

Rules: `CRITERIA.md`, frozen first (fcaa7253). Evidence: SOURCE and RECORDED VIDEO. Engine, limits and labels unchanged. **Patient use: NO-GO, as before.**

## 1. When it began
| Tool | In the fault? | Since |
|---|---|---|
| `extract-batch.mjs` | **Yes**: many videos through one browser page, same picture addresses | its first version, 19 Dec 2026 (f13f78c8), until 1 Jan 2027 |
| `edet-real.mjs` | **Yes** | 28 Dec 2026 |
| `pipeline-cost.mjs` | **Yes**, speed figures only | 29 Dec 2026 |
| `extract.mjs`, `extract-live.mjs` (10 and 13 Dec), `popup-demo.mjs` | No: a new browser for every video | - |
| `adaptive-composite.mjs` (pasted two-person scenes) | No: one fixed pair of videos per browser. It reads body positions from the main set; its four source clips are clean | - |
| NanoDet, MoveNet, RTMW3D, real phone recordings | No: no shared page, or a different address for each clip | - |

It does not touch the app: the live camera never loads pictures this way.

## 2. How much was really disturbed
Same video, model, settings and graphics chip, run again with proof for every picture.
| Old readings | Clips | Exactly equal | Disturbed clips (pictures) |
|---|---|---|---|
| **Main set**, `poses-gpu-full` | 95 | 89 | **2**: neck-lateral-flexion-3 (190 of 230), lunges-13 (4 of 449) |
| Owner's exercises | 9 | 8 | 0 |
| Owner's neck recordings | 14 | 9 | 0 |
| One-person set, 25 Dec (`np1`, `full-np1`) | 104, 69 | 99, 64 | 3 and 2 |
| Two-person baseline, 25 Dec (`conf-0.5`) | 101 | 101 | 0 |
| Its twin (`conf-0.5b`) | 101 | 95 | 6 (224 pictures) |
| Two-person set, 25 Dec (`np2`, `full-np2`), 98 of 104 clips so far | 98 | 96 | 2 in `np2`, 1 in `full-np2` |
| Heavy, Lite, smaller pictures, confidence 0.3 / 0.4 / split, processor-only, face angles, December demo videos, EfficientDet boxes | - | **open** | **open** |

"Exactly equal" means every number of every picture. So the tool itself adds no random variation: on these sets differences come from the fault.

## 3. Classification
**Verified** (no figure behind the decision changes)
| Result | Old | Clean |
|---|---|---|
| Main counting benchmark, 36 labelled clips | 28 exact, error 24 | **28 exact, error 24** |
| 13 clips without the movement | 0 counted | 0 counted |
| Owner's recordings (9) | 2 exact, error 31 | same |
| Original engine on 65 clips | - | identical |
| Whole-rep identity check; 18 switch combinations (Sprint 2) | 28 / 24 | 28 / 24 |
| Six scorecards, 31 Dec | - | identical, all 213 lines |
| Simplification: current, simple, attempts 2A and 2B | 28, 29, 30, 27 exact | same, all 81 lines. The original engine was not in this re-run; see the row above |
| Recording rate (Sprint 3): 10 a second with real times | - | every deciding row identical |
| Sideways-start study, refusal audit | - | identical; one line of the audit differs (lunges-13) |
| Two-person baseline, and the identity lock and two-person tests that used it | 29 / 23 | 29 / 23 |
| Pasted two-person scenes (Sprint 1, Sprint 2, hybrid, NanoDet) | - | source clips clean, tool safe |
| Neck on the owner's recordings; calf fix; foot rule on phone | - | inputs clean or phone data |
| Everything up to 14 Dec | - | tool not used |

**Invalidated figure, decision unchanged**
| Claim | What was wrong |
|---|---|
| "The same settings differ by 1 exact clip and 111 frames between runs: that is the noise floor" (25 Dec) | The fault. The twin's 30 / 22 becomes 29 / 23, the same as the first run. There is no such noise |
| lunges-13 counted 12 (no reference count) | 13 with its own pictures. Which is right is unknown |
| First toe-check score (10 of 48) | 7 of 48. Fails either way |

**Potentially affected, clean re-run open** (not to be quoted until closed)
| Result | Why it matters |
|---|---|
| Full against Lite against Heavy; calibrated Heavy; Full + Heavy | the choice of model |
| One-person against two-person steadiness | the choice of one-person mode |
| Confidence settings, attempts 1 and 2 | rejected partly on "14 pictures show a person before they enter": exactly what the fault could produce |
| EfficientDet hold: 9 single-person clips wrongly paused | rejected on this and on 22 wrong-person frames (limit 19); the second figure comes from a safe tool, so it fails either way |
| Smaller pictures (480, 360); face angles for the neck | supporting evidence |
| December demo videos (11 exercises) | supports keeping them off |
| 19 to 21 Dec results from the other computer | its readings are gone; replaced by the 22 Dec main set, verified above |

## 4. Corrected scorecard (main set, current engine, clean readings)
| | Result |
|---|---|
| Labelled clips exact / total error | 28 of 36 / 24 (23 missed, 1 invented) |
| of which clips with movements | 14 of 22 |
| Detection, 5 timed clips | precision 17 of 18, recall 17 of 20 |
| Clips without the movement | 0 counted in 13 |
| Owner's recordings | 2 of 9 exact, error 31 |
| Owner's counted phone sessions | lunges 20 of 20, calf raises 15 of 15 |
The labels of the downloaded clips are still Claude's, from stills. Correct extraction does not make them independent.

## 5. Experiments to reconsider
**None so far.** No pass or fail line has flipped. The open rows above are not yet judged.

## 6. What stops it coming back
- `bench/camera/frame-source.ts`: every video gets its own address; the page hashes the bytes it received (SHA-256) and the run stops, writing nothing, on any mismatch.
- Every new file of readings stores the video's hash and one hash over all its pictures. `verify-extraction.ts` cuts the pictures again and checks them.
- `bench/test/frame-source.test.ts`: 7 tests, among them a browser that reuses pictures by address, the old fault itself, and a scan that refuses any bench tool loading pictures by name. One test needs a real Chrome: it passes on this laptop and is skipped elsewhere.
- The bench tests now run with `pnpm test` and `pnpm check`, so also on GitHub.

Re-runs paused at 9 % battery. They continue from where they stopped once the laptop has power.
