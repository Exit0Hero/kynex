# Camera evidence workflow

Keep recordings, manifests, reference measurements and pose logs outside Git. The checks below run from the repository root with Node 24. For intake use Python 3.12, NumPy and FFmpeg. For approved video extraction install MediaPipe and PyAV locally and build the web pose assets first.

1. Run `python bench/phase1/scan_video.py /private/clips/*` and retain the JSON lines. This decodes video, ignores audio and flags large image changes, near-static footage and extreme exposure. Review actual content for cuts, animation, adequate joint visibility and identity. File hashes only detect exact copies.
2. Use a private JSON array of rows as in the example. Enter a documented permission reference, assign a pseudonymous person and a common source group to every derivative, and check for related subjects across clips. Leave unknowns quarantined. Set reviewedLiveAction only after review. Freeze the manifest before tuning. Set split to dev or test for approved clips. Use one common manifest for both. Test data stays sealed during development.
3. A reviewer blind to predictions annotates each event in milliseconds relative to the first decoded video frame. Record full, partial and none events and stationary intervals. Use anatomical left/right or null for bilateral. Mark verified only after independent review. Omit peakValue unless an independent, time-aligned measurement in the same unit and anatomical convention is available. Record the measurement method in angleReference.
4. Run `python bench/phase1/extract.py /private/manifest.json dev`, then `node bench/phase1/replay.mjs /private/manifest.json dev`. Paths resolve from the working directory. Logs are created exclusively. The offline Python model is a CPU proxy. The replay uses default placement, smoothing and tracking in each engine. It excludes browser camera timing, UI feedback, worker scheduling and multi-person controls. It skips absent poses. Inspect missing poses and failed placement even when no events were scored. Pose fraction measures detection availability alone. Host time excludes missing frames. Peak error covers matched events only.
5. Run `node --test bench/phase1/replay.test.mjs`. For browser diagnostics use bench/run-recording.ts with the actual recorded engine. Metadata reports capture switches, which the replay does not reproduce. Compare live phones separately.

Example of a quarantined record with an illustrative label shape

```json
[{"video":"/private/example.mp4","sha256":"replace-with-digest","log":"/private/example.json","exercise":"squat","subject":"","sourceGroup":"","permission":"unknown","permissionRef":"","reviewedLiveAction":false,"split":"quarantine","verified":false,"reviewer":"","angleReference":"","labels":{"source":"human-annotator","exercise":"squat","stationary":[{"startMs":0,"endMs":900}],"reps":[{"kind":"full","side":null,"startMs":1000,"peakMs":2000,"endMs":3000}]}}]
```

## Phase 1 evidence, 17 December 2026

The development baseline is Exit0Hero/kynex at 4ee14221. The session-timeline delivery tip 1cdacb7e is 30 commits ahead. Its PDF and timeline tests ran separately from the development source. The upstream main tip b4601e73 is 25 commits beyond the recorded sync b8809e7d. Changes including exercise media remain unmerged. Only selected source files were retrieved via GitHub. Full dependency install, pnpm check, the 288 identity suite, physical phone and deployed browser acceptance remain outstanding.

Run `node bench/run-synthetic.ts --seeds 101-102 --name baseline --engine original`, then repeat with name and engine experimental. Default synthetic suite uses generated squat and shoulder-abduction landmarks at 10–60 fps, three speeds and six perturbations. Each engine ran 432 sequences. Each missed 157 of 2964 labelled events with zero false positives. Fast movements accounted for 150 misses and squats accounted for 144. Median/p95 peak error was 3.1/11.8 degrees, median/p95 lag 115/130 ms and mean still landmark jitter 0.37% body height. No mobile or clinical inference follows. Default tracker runs exclude the asynchronous worker.

Worker freshness regression uses start 500 ms and all pairs of queue and processing times 0 through 300 ms by 10 ms with constant aspect and valid capture time. Of 961 synthetic pairs the legacy rule admitted 455 stale and 351 fresh results. The updated rule admitted 0 stale and 351 fresh. Missing or invalid capture falls back to worker start. The change applies only to worker inference. Check real capture clock quality and pose availability on phone before integration.

Drive intake decoded 92 unique files totalling 2124.44 seconds. No permission records, verified subject groups or independent labels were provided. No eligible clips entered pose inference. Single-frame screening and automated flags require human review. All filenames, hashes, footage and annotations stay outside the repository.

## Functional comparison

Sources are Hinge Health's precision motion technology page and public filings describing 3D motion and feedback. Proposed engineering weights sum to 100. They express priorities only. Do not infer a parity percentage.

| Area | Weight | Evidence |
|---|---:|---|
| Whole body and finer landmarks | 20 | Partial. Pose Full produces 33 native landmarks. Equivalent coverage of over 100 independent points remains unverified. |
| Depth and movement measurement | 20 | Partial. Image geometry and estimated world landmarks. Absolute ROM accuracy unknown. |
| Real-time audio and visual feedback | 20 | Implemented in code. Timing, cue appropriateness and performance on phones need verification. |
| Pace, alignment and depth corrections | 20 | Partial. Exercise-specific progress, fault and duration rules. Consistent pacing feedback unverified. |
| Progress and clinical review | 10 | Partial. Session results and a separate test-account PDF. Equivalent longitudinal progress score missing from audited path. |
| Mobile operation | 10 | Unverified across devices. Local model, worker fallback, camera watchdog and spatial subject guards exist. |

Phase 2 should establish independent fast squat and shoulder references first. Inspect the original and experimental traces for lost peaks and rejected cycles before changing filters. Add uncontrolled interruptions and repeated subjects to robustness checks without crossing evaluation splits.
