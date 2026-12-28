# Assessment coverage: result (28 Dec 2026, attempt 1)

Criteria: `CRITERIA.md` (committed fa95e80 before this code). **PASSED, all four rules.** Diagnostics only: no switch
needed, because nothing the patient sees or what is counted changes (rule C2).

| Rule | Result | Evidence |
|---|---|---|
| C1 consistency | **Pass**: 65/65 clips add up exactly to their span (the criteria said 56; the combined map has 65 rows, all replayed) | RECORDED VIDEO, `eval-videos.ts` coverage section |
| C2 no behaviour change | **Pass**: full / partial / uncertain identical on all 65 clips (28/36 exact, |error| 24, 0 false reps on negatives, before and after); synthetic ALL row identical (precision 100.0, recall 98.8, full ok 90.5, peak err 2.9 / 11.5) | RECORDED VIDEO + SYNTHETIC |
| C3 unit | **Pass**: 6 tests (`lib/motion-experimental/test/assessment-coverage.test.ts`): ready/active, placing, not-visible, wrong-view, a 2 s gap (1,833 ms untracked, 1 gap), a re-acquisition | UNIT |
| C4 `pnpm check` | **Pass**: lib/motion 41/41, motion-experimental 1,262 pass + 1 skipped, web 657 pass + 12 skipped, api-server 230/230, build ok | – |

## What it shows on the existing data (RECORDED VIDEO, diagnostics)

- Median clip is assessable for 42 % of its time; the rest is placing, calibrating, not visible, wrong view or no pose.
- The three labelled clips counted as zero, which make 14 of the 24 count errors, now explain themselves:
  `dr-squat-12` and `dr-squat-13` spent 100 % of their time waiting for placement; `dr-calf-raises-11` (label 6)
  spent 74 % in **wrong view**. These are setup/recording problems, not rep-rule problems, and are held-out clips:
  nothing is tuned on them.
- Owner phone session 28 Dec 07:45 (calf raise, replay): assessable 89 %; wrong view 4.5 s, untracked 5.1 s, 1 tracking gap.

Use: `eval-videos.ts` writes the coverage table; `replay-diag.ts` prints a `coverage:` line.
