# Hold timing, attempt 2 of 2: frozen acceptance criteria (27 Dec 2026, before any candidate was measured)

**Attempt 1:** interpolated crossings on the existing measures. FAILED T1 at 10–15 fps, switch `holdInterpolation` off.

**Attempt 2 scope:** a frame-rate-independent hold estimate from the unsmoothed landmarks.
- **Candidates:**
  - raw-sample threshold crossings, interpolated in time;
  - timestamp-aware smoothing with a fixed time window;
  - a combination of the two.
- **Selection:** candidates are compared offline on the selection set only. The one chosen is implemented behind a test
  switch, off by default, and judged once on everything below.
- **Not changed:** the 400 ms requirement.

**Reference (not ground truth):**
- The same recorded landmarks, interpolated and replayed at 240 fps, are an *estimate* of the hold of that movement path.
- They are interpolated from a 20 fps recording, not independently recorded. No independent hold measurement (for
  example high-speed video or a pressure plate) exists yet, so no claim of real-world hold accuracy is made.

**Selection set:**
- 27 Dec calf, run 1 (`calf-raise-2026-12-26T19-54`): clean timing, and with 8 ms jitter and 10 % dropped frames;
- 26 Dec calf, run 1 (`calf-raise-2026-12-26T18-01`): clean timing.

**Held-out set** (not looked at until the final run):
- 27 Dec morning calf, run 1 (`calf-raise-2026-12-27T08-04`);
- 24 Dec calf, run 0 (`calf-raise-2026-12-24T17-07`).

Each is run clean and with jitter and drops.

**Pass needs all of:**
- **H1:** on the selection set and the held-out set, at 10, 15, 20, 24, 30 and 60 fps:
  - mean hold error against the 240 fps reference within ±25 ms;
  - mean |error| no worse than the current measure.
- **H2:** decision changes against the reference, summed over all rates and conditions, strictly fewer than the current
  measure; no rate worse.
- **H3:** every replayable phone run (14 runs: calf raises, lunges and squats):
  - counts identical;
  - the only allowed change is a raise within 100 ms below the requirement becoming a count, listed one by one.
- **H4:** owner recordings own-ex 1–9 and the library calf-raise clips: counted reps identical, except the same listed
  allowance.
- **H5:** extra processing below 0.05 ms per frame on the laptop. The hold is computed once per rep, not per frame.
- **H6:** `pnpm check` passes.
