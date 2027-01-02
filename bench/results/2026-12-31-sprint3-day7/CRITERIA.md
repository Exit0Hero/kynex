# Sprint 3 Day 7: validation and decisions (method frozen before any Day 7 run)

Tree under test: the branch after Day 6 (82c30332) plus Day 7 bench scripts only; **no engine, app or API change on
Day 7**. Rows and limits are those of `docs/sprint-3/ACCEPTANCE-CRITERIA.md`, unchanged. Failures recorded earlier (S3-2b
still arm, S3-4a, S3-6, S3-8b) stay failed whatever today's runs show; nothing is retried or retuned.

## Runs
1. G1 and G2: `regression.sh` and `day7-suites.sh` (every new switch off), `pnpm check` (G3, G5), on the Day 6 tree.
   They ran on exactly this engine code (0eb77ee3 plus the then uncommitted Day 6 code, committed unchanged in b8f12e97), so they are cited, and
   `pnpm check` is run again on the final tree.
2. All Sprint 3 suites (`bench/sprint-3/day7-suites.sh`): episodes study (val), arm breakdown (combined, occlusion), view
   sweep, occlusion study, noisiest-set investigation, repeatability (dev, val), sampling study, baseline session, and
   S3-1 with the switch on (65 clips and 2,160 synthetic). Each must reproduce its committed data rows exactly; a
   difference is reported and explained, never overwritten. The sampling study's host-time column (M6) is a stopwatch
   value and is left out of the comparison.
   These reuse seeds 501-540: they show the results are reproducible, they are **not** fresh validation.
3. G4 is read from the 2,160-sequence ALL row (switch off and on).
4. G6 (`bench/sprint-3/frame-cost.ts`): squat, arm raise, marching; combined set, 30 fps, seed 501, 8 movements.
   Added time per frame = (tracker with `measurementEpisodes`, series and timeline recorders) minus (tracker with every
   new switch off), same frames, alternating order, 5 warm-up and 40 measured repeats. Judged: the median over repeats,
   worst exercise, at most 0.5 ms. Laptop only; phone time stays PENDING (PHYSICAL).

## Decision rule per item
- **GO (engineering)**: every rule of the item passed and nothing it depends on failed. It means "may be used in the next
  sprint's engineering work", never "may be shown to patients".
- **NO-GO**: a rule of the item failed, or it depends on a failed item for the use proposed.
- **PENDING**: needs a physical or clinical test. Never marked passed.
- For patients every measurement item is NO-GO until C1 (goniometer), C2 (real-person repeatability) and the owner's and
  physiotherapist's approval, whatever the table says.
