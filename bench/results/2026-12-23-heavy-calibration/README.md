# Heavy visibility calibration: result (23 Dec 2026)

Evidence tier: RECORDED VIDEO (95 Drive clips, RTX GPU delegate landmarks from 22 Dec; counts against the existing
Claude-labelled counts, not human annotation). Criteria: `CRITERIA.md`, frozen before any calibrated result.

Calibration: per-joint quantile mapping of Heavy's image and world visibility onto Full's, fitted on the 19 **dev**
clips (6,126 paired frames at identical timestamps). Positions unchanged. Map: `heavy-visibility-map.json`
(101 quantile knots per joint; distribution statistics only, no positions). The biggest shifts are the lower limbs:
the median image visibility of the left knee goes from 0.54 (Heavy) to 0.84 (Full's scale), left ankle 0.67 to 0.89,
wrists 0.82-0.89 to 0.95-0.96. A first run was invalid (the tool wrote scores into empty no-person frames); fixed
before any result was read, then run once.

| | Full | Heavy, raw | **Heavy, calibrated** |
|---|---|---|---|
| dev exact / \|error\| | 7/10, 5 | 7/10, 5 | **8/10, 4** |
| val exact / \|error\| | 5/5, 0 | 5/5, 0 | 5/5, 0 |
| required-joint coverage median, dev / val | 91 / 84 % | 69 / 73 % | **91 / 94 %** |
| false reps on 13 negatives | 0 | 0 | 0 |
| raw jitter median (89 clips) | 0.0116 | 0.0079 | **0.0091 (-22 %)** |
| raw limb-length CV median | 0.115 | 0.092 | **0.104 (-10 %)** |
| held-out exact / \|error\| (reported only) | 3/8, 19 | 2/8, 21 | 2/8, 21 |

Per clip: squat (8) dev 6/6 again (raw Heavy lost its first squat); lunges (7) dev 4 = label (Full 5, counting the
clip's opening partial lunge); **held-out lunges (5): 3 of 5, Full 5 of 5**.

Verdict against the frozen rules: **all five met on dev + val.** Calibrated Heavy counts at least as well as Full there,
with landmarks about a fifth steadier and more consistent limb lengths. Jitter rose from raw Heavy's 0.0079 because
more joints now pass the visibility gate, so more (harder) points are measured. That is the calibration working.

What this does and does not mean:
- Heavy still cannot run live: it failed the phone timing criteria (`../2026-12-22-heavy-phone`: 11 fps against 24).
- Calibrated Heavy is now a usable **offline** model: re-analysing saved recordings, research reference and reports,
  where time does not matter. Nothing in the app is changed.
- Held-out lunges (5) is worse with Heavy (3 vs 5). With one held-out lunge clip this is not conclusive either way, but
  it is a warning against assuming Heavy is better everywhere.
- Steadier is not the same as more accurate: no landmark ground truth exists.
