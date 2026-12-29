# Frozen camera regression after the upstream merge (29-30 Dec 2026)

Tier: RECORDED VIDEO (65 real clips, hand-counted labels) + UNIT/SIMULATED (sweeps, synthetic, composites).
Compared byte for byte with the accepted sprint commit da03898 (tag `camera-sprint-2026-12-29`). Nothing tuned or re-labelled.

Run: final tree 7dca0e1 (merge 420fcff + sign-up fix), 2026-12-29T19:22Z.
- 65 real clips (patient setting): identical (exact 28/36, total |count error| 24)
- 65 real clips (whole-rep check on): identical to da03898
- form sweep (ROM/form): identical
- tracking-gap sweep: identical
- tracking-gap sweep with whole-rep check: identical
- occlusion sweep: identical
- 120-condition matrix: identical
- 120-condition matrix, whole-rep on: identical
- 2,160 synthetic (patient): identical
- 2,160 synthetic (whole-rep on): identical
- composites: {"today":{"wrongM":196,"wrongRepsAll":1,"wrongRepsSwap":1,"wrongFaults":0,"reps":40,"disc":0,"discWrong":0},"WR":{"wrongM":196,"wrongRepsAll":0,"wrongRepsSwap":0,"wrongFaults":0,"reps":39,"disc":0,"discWrong":0}}
- composites: lost (alone/background/reflection): none
- original engine on 65 clips: identical to da03898's original

Every line is identical to da03898: the merge changed no camera behaviour, with the whole-rep check off (patients) or on (test accounts).
The 13 TODO tests and the 22 upstream camera changes not taken are listed in `docs/camera-evidence/2026-12-29_upstream-camera-overlap.md`.
App checks on the same tree: `pnpm check` passed (motion 41, experimental 1296, web 887 + 13 todo + 12 skipped, api 484 + 1 skipped).

## For reference only: upstream's newer original engine (not adopted)

Upstream's `lib/motion` at b8f0624 (12 counting commits), run on the same 65 clips with the Day 7 scoring, before it was set back to
the sprint version (it would switch on the 11 inactive exercises). RECORDED VIDEO tier, 22 labelled clips, 8 held out.

| Engine | Held out: exact of 8 / total error / false reps on 13 no-exercise clips | All 65: exact of 22 / total error / false reps on 14 |
|---|---|---|
| Original at da03898 (kept here) | 3 / 23 / 2 | 7 / 47 / 2 |
| Upstream original at b8f0624 | 5 / 13 / 4 | 11 / 33 / 4 |
| Ours (patient setting) | 3 / 19 / 0 | 14 / 24 / 0 |

Upstream's newer engine is closer on the 8 held-out clips but counts more reps when no exercise is done (dr-calf-raises-8 0→1,
dr-calf-raises-12 2→3). Small sample: no conclusion beyond "worth evaluating its counting changes one by one".
`run.sh` reads private pose files and scratch baselines outside the repository; it is kept to show exactly what was compared.
