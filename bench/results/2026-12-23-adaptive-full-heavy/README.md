# Adaptive Full + Heavy: result (23 Dec 2026): REJECTED

Evidence tier: RECORDED VIDEO simulation (95 clips) plus the PHYSICAL phone timings of 22 Dec. Criteria:
`CRITERIA.md`, frozen before the run. One attempt, as planned.

| | Full | Full + Heavy where Full is unsure |
|---|---|---|
| frames that called Heavy | 0 | **40.8 %** (13,309 of 32,625) |
| estimated phone cost per frame (54 + 86 p) | 54 ms | **89 ms** (about 11 fps) |
| dev exact / \|error\| | 7/10, 5 | 7/10, 5 |
| val exact / \|error\| | 5/5, 0 | 5/5, 0 |
| negatives, false reps | 0 | 0 |
| raw jitter / limb CV median (90 clips) | 0.0119 / 0.115 | 0.0111 / 0.115 |
| frames with a limb spike, median per clip | 0.00 % | 0.22 % (model switching) |
| held-out exact / \|error\| (reported) | 3/8, 19 | 3/8, 19 |

Verdict: fails rule 1 (no counting gain on dev + val: identical) and rule 2 (Heavy needed on 41 % of frames, against a
6.3 % budget). Full is "unsure" (two or more limb joints between 0.3 and 0.7 visibility) on a large share of
ordinary frames, mostly side views where the far limbs are half-hidden, so a confidence trigger cannot keep Heavy
rare. Switching models frame to frame also adds small limb spikes.

What would change this: a phone fast enough to run Heavy at >= 24 fps (then Heavy alone, calibrated, is the simpler
design), or a trigger tied to a specific measurement moment (for example the bottom of a rep), which needs
event-level annotations to evaluate. Neither is available now. Full stays the only live model.
