# Day 3 report: repetition intelligence (28 Dec 2026)

## What I looked at
1. **Synthetic misses (SYNTHETIC):** with the patient setting, precision 100 %, recall 98.8 %. All 173 missed reps are
   partial reps right at the partial-rep threshold (knee 131-132 deg); no full rep is missed. Not a bug: a boundary.
   Correction: the Day 1 history row used the default setting (full ok 90.5 %), not the patient setting; `baseline.ts`
   now runs the patient setting and the old row is marked.
2. **Real-clip errors (RECORDED VIDEO):** the remaining count errors on valid clips are items already closed (squat-7,
   lunges-7: first placement) or landmark noise (squat-3, 5 vs 6 between GPU and CPU). Zero-count clips are recordings
   the engine should refuse. Nothing new to fix there.
3. **Tracking gaps (new, SYNTHETIC):** what happens when the camera loses the person for 0.1-4 s mid-set. Rules frozen
   first (6c8133e).

## Findings
- No gap ever adds a rep (G1) or joins a rep across a lost person (G3): 0 of 192 cases.
- Plain gaps never lose a rep beyond those the gap hid.
- **Bug found:** after the person is re-found, 8 exercises that measure from a standing reference (neck rotation, neck
  side bend, chin tuck, shoulder shrug, side bend, trunk rotation, back extension, calf raise) need 1.5 s of standing
  still again. A person who carries on is silently not counted for the rest of the set (up to 4 reps lost; 36 cases).

## Fix (switch, off for everyone)
- Attempt 1 (criteria 3a41c39): reuse the old reference when the person is back in the same position. 36 -> 2 failures;
  failed. It exposed a deeper hazard: a reference can be captured mid-movement (safety register H11).
- Attempt 2 (criteria 470077b): plus, while the old reference is held, a fresh capture must be still throughout.
  **Passed all four rules:** 0 of 192 failures; a person in a different position (15 deg) gets a fresh reference;
  switch off = identical; no real clip changes. Test accounts: `?camrr=1`.
- Not yet: a phone check (one such exercise, stepping out of view mid-set) before it is offered to anyone.

## Checks
- `pnpm check` (typecheck + test + build): pass. lib/motion 41/41; motion-experimental 1,268 pass + 1 skip; web 657 + 12 skip;
  api 230/230.
- Bench typecheck: pass. Bench tests `gap-sweep.test.ts`: 2/2.
- Patient-setting synthetic: precision 100 %, recall 98.8 %, 0 false reps, full ok 98.8 %, peak error 1.7 / 7.5 deg (unchanged).
- 65 drive-dataset clips: identical with the switch off; identical with it on (28/36 exact, |error| 24, 0 false reps on
  negatives).
- CI on GitHub: not checked yet for these commits.

## Commits
6c8133e sweep rules frozen · 3a41c39 fix criteria frozen · 470077b attempt 1 failed, attempt 2 criteria, H11 ·
0fd941c sweep + baseline correction · c68a19c attempt 2 passed (switch off) · this report.

## WhatsApp summary
> Day 3 (rep counting): Checked where counting goes wrong. Simulated misses are only borderline half-reps, and real-video
> errors are already-fixed cases. New test: the camera losing the person for up to 4 seconds. It never adds a false rep.
> Found one real bug: for 8 neck/trunk/calf exercises, after the camera re-finds the person it waited for them to stand
> still again and stopped counting if they kept going. Fixed on the second try, but switched off for everyone until a
> phone check. Tomorrow: form assessment.
