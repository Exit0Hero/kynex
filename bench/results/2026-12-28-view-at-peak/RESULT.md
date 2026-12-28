# Body turn at each rep's peak: result (28 Dec 2026, attempt 1)

Criteria `CRITERIA.md` (d6c63fa, committed before the code). Diagnostics only; no reading or decision changes.

| Rule | Result |
|---|---|
| V1 counts unchanged | **Pass**: full / partial / uncertain identical on all 65 clips; synthetic ALL row identical (see below) |
| V2 unit | **Pass**: 3 tests (`lib/motion-experimental/test/turn-at-peak.test.ts`): facing 0 deg, 40 deg turn reads 40 +- 5, unknown turn null |
| V3 `pnpm check` | **Pass**: lib/motion 41/41, motion-experimental 1,265 pass + 1 skipped, web 657 pass + 12 skipped, api-server 230/230, build ok; synthetic ALL row identical (precision 100.0, recall 98.8, full ok 90.5) |

## What real reps look like (RECORDED VIDEO, drive-dataset clips, GPU Full landmarks)

| exercise | intended view | reps | median turn | 10th-90th percentile |
|---|---|---|---|---|
| glute-bridge | side | 7 | 87 | 86-89 |
| forward-lunge | side | 37 | 85 | 45-89 |
| neck-side-bend | front | 3 | 6 | 5-6 |
| shoulder-abduction | front | 6 | 4 | 1-23 |
| shoulder-flexion | side | 9 | 52 | 36-89 |
| squat | front | 25 | 33 | 10-85 (side-on squats use the side-view variant) |

These are internet clips, not patients following Kynex's setup screen, so they show what the engine must cope with,
not how patients will stand. Shoulder flexion is often filmed at an oblique 36-52 deg; its metric is a 3D joint angle
(model world coordinates), which does not shrink with turn on an ideal skeleton but depends on the model's depth
estimate, its weakest axis. The picture-plane exercises that do shrink (side bend, back extension, corner stretch:
about 60 % at the gate edge, `docs/CAMERA_VIEW_SENSITIVITY.md`) have no recordings yet, so their real impact is unknown.
