# Phase 2 baseline results (6 Dec 2026)

Cases, input and definitions: `2026-12-06_phase2_cases.md` (frozen before the runs, commit 806bd8d).
Label: **RECORDED VIDEO**, desktop Chromium on the PC's GPU, the compiled Kynex session screen (build 806bd8d), test
account 00001, audio muted. 24 runs (4 cases x 3 paired repeats x 2 engines), all valid. Excluded and re-run: 8 runs where
the harness gave the camera a wrong file path (the app correctly showed "Count by tapping"), 1 run whose data could not be
saved (disk full). Analysis: `experiments/phase2/analyse_p2.mjs` (research repo). Ranges are min-max over the 3 repeats.

| Case / engine | First skeleton (s) | Pose slots, all / after start (%) | Dropouts > 1.5 s | Still jitter max, raw / drawn (% body) | Capture to drawn, median / p95 (ms) | Drawn behind model, hip / knee / wrist (ms) | Drawn vs model p95, hips / wrists (% body) | False warnings | Crop warn / recover (s) | Absent warn / back (s) | Reps |
|---|---|---|---|---|---|---|---|---|---|---|---|
| F2 Original | 6.4-7.0 | 78-81 / 98-99 | 0 | 0.23-0.27 / 0.35-0.42 | 57-58 / 89-97 | 110 / 90 / 115 | 9.5-9.7 / 15.3-15.8 | 0 | 0.7 / 1.2-1.3 | 1.53-1.55 / 0.05 | 0 |
| F2 Experimental | 6.4-7.1 | 65-76 / 80-95 | 0 | 0.23-0.31 / 0.36-0.49 | 53-57 / 86-93 | 110 / 90-95 / 115 | 9.7-9.9 / 15.6-15.8 | 0 | 0.7 / 1.2 | 1.52-1.53 / 0.05 | 10 |
| F3 Original | 5.1-6.3 | 64-82 / 74-98 | 0 | 0.24-0.28 / 0.30-0.35 | 50-55 / 82-88 | 115 / 115 / 110 | 13.2-13.5 / 23.0-23.6 | 0 | 0.7 / 1.2 | 1.52 / 0.05 | 0 |
| F3 Experimental | 4.2-6.3 | 72-86 / 87-98 | 0 | 0.22-0.29 / 0.17-0.40 | 48-54 / 81-88 | 115-120 / 110-120 / 105-115 | 13.2-13.3 / 23.3-23.4 | 0 | 0.7-0.8 / 1.2 | 1.51-1.54 / 0.05 | 15 |
| F4 Original | 4.8-6.8 | 71-81 / 86-93 | 0 | 0.25-0.32 / 0.22-0.32 | 49-53 / 80-87 | 130 / 135 / 130 | 5.0-5.3 / 7.8-8.3 | 0 | 0.8-0.9 / 1.2 | 1.50-1.53 / 0.04 | 1 |
| F4 Experimental | 4.3-4.5 | 83-87 / 95-98 | 0 | 0.23-0.26 / 0.14-0.18 | 49-51 / 82-85 | 130 / 135-140 / 130 | 5.0-5.2 / 7.9-8.0 | 0 | 0.8-0.9 / 1.2 | 1.52-1.53 / 0.05 | 8 |
| S2 Original | 4.3-4.4 | 86 / 97-98 | 0 | 1.93-2.09 / 1.13-1.27 | 49-50 / 85-86 | 80-90 / 65-75 / 80-100 | 14.0-15.7 / 20.0-21.2 | 0 | **missed** | 1.52 / 0.05 | 0 |
| S2 Experimental | 4.3-5.5 | 80-86 / 95-97 | 0 | 1.96-1.99 / 1.13-1.16 | 49-52 / 83-87 | 85-95 / 70 / 90-100 | 14.3-15.0 / 19.4-21.2 | 0 | **missed** | 1.51-1.53 / 0.04 | 0 |

## What this shows
- **Engines:** identical on everything upstream of counting (shared model, smoother, drawing), as expected. They differ in
  reps: Original counted 0-1 on F2, F3, F4 where Experimental counted 8-15. That is a Phase 3 (counting) finding, not
  checked against human truth.
- **Drawn skeleton lag (all 24 runs):** the drawn skeleton trails the model's own output by 65-140 ms; during movement it is
  8-24% of body height away from the model's wrists and 5-16% from its hips (p95). Cause: the One Euro smoother
  (`filters.ts`, min cutoff 1.2, beta 0.05), the same in both engines. This is distance from the model output, not from the
  real body (no annotation exists).
- **Start-up (all 24 runs):** the first skeleton appears 4.2-7.1 s after the camera opens; the first model run alone takes
  4-7 s and blocks the page. Desktop GPU; the phone was not measured.
- **Stability:** no dropout over 0.53 s after start-up; the shortfall below 100% is 1-2 slot gaps where no frame was
  processed in time. Still jitter is small front-on (drawn max 0.5% of body height); side-on the raw model jitters ~2%.
- **Framing:** no false warnings. Lower body out of frame: warned in 0.7-0.9 s front-on, **never side-on (6 of 6 runs)**
  (counting paused from 30.8 s instead; cause not investigated). Nobody in view: "can't see you" after 1.5 s as designed.
- **Latency (browser proxy only):** camera capture to skeleton drawn, median 48-58 ms, p95 80-97 ms. Display refresh adds up
  to ~17 ms (ESTIMATE). **Physical end-to-end latency was not measured** (needs an external high-frame-rate recording of
  body and screen). No physical-phone Phase 2 session has been recorded yet.

## Limitations
One person per case, three front-view cases and one side view, all dev-split (seen during development); desktop, not a
phone; labels by construction, whole-body visibility in the unshifted clips assumed, not human-verified; the time mapping
has about 0.5 s uncertainty (boundaries excluded).
