# Picture mix-up in the extraction tools: final audit and corrected scorecard (2 Jan 2027)

Rules: `CRITERIA.md`, frozen first (fcaa7253). Evidence: SOURCE and RECORDED VIDEO. Engine, limits and labels unchanged.
**No past decision is reversed. No experiment is reopened. Patient use: NO-GO, as before.**

## 1. When it began
| Tool | In the fault? | Since |
|---|---|---|
| `extract-batch.mjs` | **Yes**: many videos through one browser page, same picture addresses | its first version, 19 Dec 2026 (f13f78c8), until 1 Jan 2027 |
| `edet-real.mjs` | **Yes** | 28 Dec 2026 |
| `pipeline-cost.mjs` | **Yes**, speed figures only | 29 Dec 2026 |
| `extract.mjs`, `extract-live.mjs` (10 and 13 Dec), `popup-demo.mjs` | No: a new browser for every video | - |
| `adaptive-composite.mjs`, `composite.html` (pasted two-person scenes) | No: one fixed pair of videos per browser, or each video under its own name. Source clips clean | - |
| NanoDet, MoveNet, RTMW3D, neck measurements, real phone recordings | No shared page, or a different address for each clip | - |

The app is not affected: the live camera never loads pictures this way.

## 2. How much was disturbed
Same video, model, settings and graphics chip, run again with proof for every picture. "Disturbed" = a shoulder, hip, knee
or ankle more than 5 % of the picture away, or a person appearing or disappearing.
| Old readings | Clips | Exactly equal | Disturbed clips (pictures) |
|---|---|---|---|
| **Main set**, Full model | 95 | 89 | 2 (194) |
| Owner's exercises / owner's neck recordings | 9 / 14 | 8 / 9 | 0 / 0 |
| Heavy | 95 | 86 | 1 (1) |
| Lite | 95 | 84 | 2 (13) |
| Picture height 480 / 360 | 95 / 95 | 86 / 85 | 3 (203) / 3 (153) |
| One person, 25 Dec (40 s / full length) | 104 / 69 | 99 / 64 | 3 / 2 |
| Two people, 25 Dec (40 s / full length) | 104 / 69 | 102 / 68 | 2 (72) / 1 (1) |
| Confidence 0.5 / its twin | 101 / 101 | 101 / 95 | 0 / 6 (224) |
| Confidence split (0.5 / 0.3 / 0.3) | 101 | 99 | 2 (216) |
| Confidence 0.3, 42 of 101 re-run on the same chip | 42 | 42 | 0 |
| Face model, neck clips | 26 | 18 | 4 (268) |
| **Person detector, EfficientDet** | 69 | 46 | **23 (2,804 of 24,016)** |

Many settings give every number of every picture back, so the tool itself adds no random variation.

## 3. Every corrected experiment, in the owner's order
| # | Experiment | Original result | Corrected result | Original decision still valid? | Reconsider a rejected setting? |
|---|---|---|---|---|---|
| 1 | **Full** (in use) | 28 of 36 exact, error 24, 0 false | same | **Yes**, Full stays | - |
| 1 | **Lite** | 27, error 27, 1 false; 21 % shakier | same | **Yes**, rejected | No |
| 1 | **Heavy** | 27, error 26; 32 % steadier; joints seen 49 % | same | **Yes**, not adopted | No |
| 1 | Heavy, calibrated (offline use only) | 28, error 25; 22 % steadier; all five rules met | same | **Yes**, offline only. It failed the phone speed test, which did not use this tool | No |
| 1 | Full + Heavy mix | 28, error 24; no gain | same | **Yes**, rejected | No |
| 2 | **Confidence 0.3** | 28, error 27; 91 pictures with a person before they enter | on clean readings (other chip, see note): 27, error 30; 83 | **Yes**, rejected | No |
| 2 | **Confidence 0.4** | 27, error 27; 55 | on clean readings (other chip): 27, error 28; 71 | **Yes**, rejected | No |
| 2 | **Split confidence** | empty pictures -20 % (needed -30 %); 14 before entry (needed 0) | -20 %; **14** | **Yes**, rejected. The 14 are real, not the fault | No |
| 2 | "Two identical runs differ by 1 clip and 111 pictures" | 30, error 22 in the twin | **29, error 23: no difference** | The claim was wrong. No decision rested on it alone | - |
| 3 | **One person** against two, full clips | 28, error 24 against 28, error 25 | same | **Yes**, one-person mode stays | No |
| 3 | The same, first 40 s (indicative) | 27, error 23 against 27, error 26 | 27, error **25** against 27, error 26 | Yes. Squat 12's two reps were another video's | No |
| 3 | Shake, two people against one (still) | 1.74 and 2.27 times | 1.74 and 2.27 times | **Yes** | No |
| 3 | Drawing filter of 25 Dec | 1.15 and 1.16 (limit 0.50) | same | **Yes**, rejected | No |
| 3 | Lunge geometry, repeatability | knee 3°, worst tenth 13-14° | 3°, worst tenth 10-13° | **Yes** | No |
| 3 | Identity lock, native two-person test | used confidence 0.5 and pasted scenes | inputs exactly equal | **Yes**, rejected | No |
| 4 | **EfficientDet hold**, real clips | 23 exact, error 47; 9 of 63 wrongly changed | **26 exact, error 38; 3 of 63** | **Yes, still fails**: 28, 24 and 97 % needed (95.2 %); 22 wrong-person pictures, limit 19, from a safe tool | **No** limit flips. "Much worse than NanoDet" is withdrawn |
| 4 | EfficientDet on a schedule | 24, error 42 to 44 | **27, error 34 to 35** | **Yes, still fails** (28 and 24 needed; pasted scenes fail too) | No |
| 4 | NanoDet hold | 27, error 35 | same | **Yes**, rejected | No |
| 5 | **Picture height 480** | 27, error 26; person found 47 % against 63 % in negative clips | same | **Yes**, full picture stays | No |
| 5 | **Picture height 360** | 27, error 26; 46 % | 27, error **25**; 46 % | **Yes** | No |
| 5 | Speed: two people against one | 1.5 to 1.65 times slower (charger) | 2.0 to 2.4 times slower (battery) | **Yes** | No |
| 5 | Speed: detector on every picture | about 33 ms more (charger) | 70 to 110 ms more (battery); body points identical | **Yes** | No |
| 6 | December demo videos (20 Dec) | 23 rows of counts | all 23 the same with the engine of that day | **Yes**, the 11 exercises stay off | No |
| 6 | Face model as a neck check | no face in 5 of 16 clips | **4 of 16** (one clip 99 %, not 0 %) | **Yes**: it rests on the owner's clips, unchanged | No |
| 6 | Drawing filters of 22 Dec (body scale, noise band) | 1.000, 0.994, 1.000 (limit 0.95) | 1.003, 0.990, 1.000 on the clean main set | **Yes**, rejected | No |
| 6 | Joint-jump guard (21 Dec) | made counting worse | error 25 against 24, one real rep lost | **Yes**, off | No |
| 6 | Rep peak refinement (20 Dec) | no count changed | no count changed | **Yes**, on | - |
| 6 | RTMW3D against Full (21 Dec) | error 15 against 14 on 11 clips | Full's error is **2** with today's engine | **Yes, more clearly** | No |
| 6 | MoveNet as a second opinion | agree on 98.6 % | not repeatable; the fault could only lower agreement | **Yes** | No |
| 6 | Sprint 1 to 3 clip checks, six scorecards, simplification, recording rate, sideways start | - | every deciding figure the same | **Yes** | No |

**Note on confidence 0.3 and 0.4.** The first runs were on the Intel chip, which was too slow on battery to repeat in
full (42 of 101 clips of 0.3, all exactly equal; 0.4 not started). All 101 clips were run instead on the NVIDIA card and
compared with a clean 0.5 run on the same card (28, error 25). That tests the decision fairly; it is not a like-for-like
repeat of the old numbers.

**Note on speed.** Measured on battery with nothing else running, so slower than the December charger figures. Only the
direction is confirmed.

## 4. Classification
| Class | Results |
|---|---|
| **Verified** | Main counting benchmark; owner's recordings; models; split confidence; one-person mode (full clips); picture height 480; NanoDet hold; neck fixes; calf fix; foot rule; demo videos; Sprint 1 to 3; everything up to 14 Dec |
| **Invalidated figure, decision valid** | EfficientDet hold and schedules; twin "noise floor"; 40-second one-person count; 360 height by one rep; face model's share of clips; RTMW3D's MediaPipe column; lunges-13 (12, now 13; no reference count); first toe-check score (10, really 7) |
| **Potentially affected, decision re-tested on clean readings** | Confidence 0.3 and 0.4; processor-only set of 22 Dec (drawing filters); 19 to 21 Dec results from the other computer; December speed figures |
| **Potentially affected, cannot be repeated** | MoveNet agreement percentages |
| **Decision reversed** | none |

Each affected record carries a dated correction note. Original figures are left in place.

## 5. Corrected camera scorecard (clean readings, current engine)
| | Result |
|---|---|
| Labelled clips exact / total error | **28 of 36 / 24** (23 missed, 1 invented) |
| of which clips with movements | **14 of 22** |
| Clips without the movement | 0 counted in 13 |
| Detection, 5 timed clips | precision 17 of 18, recall 17 of 20 |
| Owner's recordings | 2 of 9 exact, error 31 |
| Owner's counted phone sessions | lunges 20 of 20, calf raises 15 of 15 |
| Deliberately wrong movements counted as valid | 8 of 25 |
| Joint angles against a measuring instrument | not measured |
| Real two-person recordings | none |

**The labels are the weak point, not the extraction.** Claude made the labels of the downloaded clips from stills. Correct
pictures do not make them independent. Two people need to count the prepared pack before any of this is called validated.

## 6. What stops it coming back
- `bench/camera/frame-source.ts`: every video gets its own address; the page hashes the bytes it received (SHA-256) and the
  run stops, writing nothing, on any mismatch.
- Every new file of readings stores the video's hash and one hash over all its pictures. `verify-extraction.ts` cuts the
  pictures again and checks them.
- `bench/test/frame-source.test.ts`: 7 tests, among them a browser that reuses pictures by address, the old fault itself, and
  a scan that refuses any bench tool loading pictures by name. One needs a real Chrome and is skipped on GitHub.
- The bench tests run with `pnpm test` and `pnpm check`.

Clean readings stay on the owner's laptop (`data/clean-2027-01-01`, private). Use them for every new benchmark.
