# Development record (seeds 101-132 only; before the held-out data)

Same sessions, 10 seeds each, SIMULATED. The Sprint 3 detector is shown for comparison; its committed results are unchanged.

## Sprint 3 detector (seeds 101-110)
| Rule | Case | Result | Limit | |
|---|---|---|---|---|
| 3C-1 | squat, still person | 0.32 per 10 min (2 in 62 min; clean 0.0, noise 0.0, spikes 1.0, irregular 0.0, occlusion 0.0, combined 1.0) | 1 | pass |
| 3C-1 | squat, doubt or loss | 0 of 60 | 0 | pass |
| 3C-1 | shoulder-abduction, still person | 13.04 per 10 min (85 in 65 min; clean 0.0, noise 8.3, spikes 11.0, irregular 9.2, occlusion 8.3, combined 41.4) | 1 | **FAIL** |
| 3C-1 | shoulder-abduction, doubt or loss | 0 of 120 | 0 | pass |
| 3C-1 | marching, still person | 43.53 per 10 min (264 in 61 min; clean 0.0, noise 12.9, spikes 10.9, irregular 19.8, occlusion 12.9, combined 204.8) | 1 | **FAIL** |
| 3C-1 | marching, doubt or loss | 0 of 120 | 0 | pass |
| 3C-2 | shoulder-abduction, resting side | 6.83 per 10 min (20 in 29 min) | 1 | **FAIL** |
| 3C-2 | marching, resting side | 20.80 per 10 min (35 in 17 min) | 1 | **FAIL** |
| 3C-3 | found, squat and arm raise | 98.8 % | 95 % | pass |
| 3C-3 | range error, median / 95th | 0.98 / 5.00 deg | 1.7 / 7.5 | pass |
| 3C-3 | squat 10 deg | 85.4 %; error 1.7 / 7.2 | 90 % | **FAIL** |
| 3C-3 | squat 15 deg | 99.2 %; error 1.2 / 6.2 | 90 % | pass |
| 3C-3 | squat 20 deg | 100.0 %; error 1.1 / 5.9 | 90 % | pass |
| 3C-3 | squat 30 deg | 100.0 %; error 1.0 / 5.5 | 90 % | pass |
| 3C-3 | squat 40 deg | 100.0 %; error 1.0 / 5.0 | 90 % | pass |
| 3C-3 | shoulder-abduction 20 deg | 100.0 %; error 0.8 / 4.6 | 90 % | pass |
| 3C-3 | shoulder-abduction 30 deg | 100.0 %; error 0.8 / 3.9 | 90 % | pass |
| 3C-3 | shoulder-abduction 50 deg | 100.0 %; error 0.9 / 4.3 | 90 % | pass |
| 3C-3 | shoulder-abduction 70 deg | 100.0 %; error 1.0 / 4.6 | 90 % | pass |
| 3C-3 | marching 20 deg | 97.9 %; error 6.0 / 9.7 | 90 % | reported |
| 3C-3 | marching 35 deg | 100.0 %; error 8.7 / 12.6 | 90 % | reported |
| 3C-3 | marching 50 deg | 100.0 %; error 10.1 / 13.7 | 90 % | reported |
| 3C-4 | squat, beyond band | 8.1 % (occlusion 2.2, combined 13.9; slow 7.9, normal 6.7, fast 9.7) | 5 % | **FAIL** |
| 3C-4 | squat, kept share | 74.9 % of 958 matched, 960 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | shoulder-abduction, beyond band | 7.5 % (occlusion 2.5, combined 12.4; slow 3.3, normal 7.0, fast 12.1) | 5 % | **FAIL** |
| 3C-4 | shoulder-abduction, kept share | 75.2 % of 960 matched, 960 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | marching, beyond band | 8.1 % (occlusion 4.0, combined 12.3; slow 4.5, normal 7.2, fast 12.8) | 5 % | **FAIL** |
| 3C-4 | marching, kept share | 74.1 % of 952 matched, 960 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-5 | squat, false change | 8.3 % (10 of 120; full 3.3, limited 13.3) | 5 % | **FAIL** |
| 3C-5 | squat, smallest detectable change | 5.0 deg | 4.5 | **FAIL** |
| 3C-5 | squat, true change of 9 deg found | 77.5 % | 80 % | **FAIL** |
| 3C-5 | squat, insufficient confidence | 16.7 % | 18.7 % | pass |
| 3C-5 | shoulder-abduction, false change | 3.3 % (8 of 240; full 2.5, limited 4.2) | 5 % | pass |
| 3C-5 | shoulder-abduction, smallest detectable change | 26.5 deg | 23 | **FAIL** |
| 3C-5 | shoulder-abduction, true change of 46 deg found | 90.8 % | 80 % | pass |
| 3C-5 | shoulder-abduction, insufficient confidence | 4.6 % | 5.8 % | pass |
| 3C-5 | marching, false change | 9.2 % (22 of 240; full 18.3, limited 0.0) | 5 % | **FAIL** |
| 3C-5 | marching, smallest detectable change | 26.0 deg | 17.5 | **FAIL** |
| 3C-5 | marching, true change of 35 deg found | 83.8 % | 80 % | pass |
| 3C-5 | marching, insufficient confidence | 1.3 % | 4.6 % | pass |
| 3C-6a | error shares, half A | half B | depth 192 | 84; shoulder and hip wobble 3 | 14; hidden joints 18 | 5; other -113 | -3; overlap 233 | 10 %; largest gap 109.5 | 5 points | **FAIL** |
| 3C-6b | reliable arm raises, combined set, 15 fps | median 3.10, 95th 10.19 deg | 7.5 | **FAIL** |
| 3C-6b | reliable arm raises, combined set, 30 fps | median 1.87, 95th 6.05 deg | 7.5 | pass |

## Steps tried
1. Average the raw angle, limit = 1.5 x largest still swing: false arm movements 13.0 -> 0.5 per 10 min, but range errors doubled (an angle from shaky points near straight always reads bent).
2. Average the filtered angle: ranges recovered; false movements still 2.3 (arm) and 9.7 (marching).
3. Steady the joints before the angle: alone it did not remove the resting bias (4-5 deg left). Hypothesis wrong, kept for the peak.
4. Start value from the joints averaged over the whole still second: 95th percentile range error 5.7 -> 4.2 deg.
5. Limit from the spread, not the largest swing; a smaller movement must last longer: arm 0.4-1.1.
6. Resting level = median of the last still seconds: marching 13 -> 0.
Settings compared on seeds 111-117: margin 4 / 4.5 / 5 / 6 spreads, duration 600 / 700 / 750 / 800 ms.

## Final settings, before the last peak-fit width change (seeds 121-130)
| Rule | Case | Result | Limit | |
|---|---|---|---|---|
| 3C-1 | squat, still person | 0.00 per 10 min (0 in 62 min; clean 0.0, noise 0.0, spikes 0.0, irregular 0.0, occlusion 0.0, combined 0.0) | 1 | pass |
| 3C-1 | squat, doubt or loss | 0 of 60 | 0 | pass |
| 3C-1 | shoulder-abduction, still person | 0.62 per 10 min (4 in 65 min; clean 0.0, noise 0.0, spikes 0.0, irregular 0.0, occlusion 0.0, combined 3.7) | 1 | pass |
| 3C-1 | shoulder-abduction, doubt or loss | 0 of 120 | 0 | pass |
| 3C-1 | marching, still person | 0.33 per 10 min (2 in 60 min; clean 0.0, noise 1.0, spikes 0.0, irregular 0.0, occlusion 1.0, combined 0.0) | 1 | pass |
| 3C-1 | marching, doubt or loss | 0 of 120 | 0 | pass |
| 3C-2 | shoulder-abduction, resting side | 0.70 per 10 min (2 in 28 min) | 1 | pass |
| 3C-2 | marching, resting side | 0.00 per 10 min (0 in 17 min) | 1 | pass |
| 3C-3 | found, squat and arm raise | 99.6 % | 95 % | pass |
| 3C-3 | range error, median / 95th | 0.93 / 3.98 deg | 1.7 / 7.5 | pass |
| 3C-3 | squat 10 deg | 94.2 %; error 1.2 / 4.9 | 90 % | pass |
| 3C-3 | squat 15 deg | 100.0 %; error 1.1 / 4.6 | 90 % | pass |
| 3C-3 | squat 20 deg | 100.0 %; error 1.0 / 4.7 | 90 % | pass |
| 3C-3 | squat 30 deg | 100.0 %; error 1.0 / 4.3 | 90 % | pass |
| 3C-3 | squat 40 deg | 100.0 %; error 1.1 / 4.5 | 90 % | pass |
| 3C-3 | shoulder-abduction 20 deg | 100.0 %; error 0.8 / 3.0 | 90 % | pass |
| 3C-3 | shoulder-abduction 30 deg | 100.0 %; error 0.9 / 3.0 | 90 % | pass |
| 3C-3 | shoulder-abduction 50 deg | 100.0 %; error 0.8 / 3.5 | 90 % | pass |
| 3C-3 | shoulder-abduction 70 deg | 100.0 %; error 1.0 / 3.7 | 90 % | pass |
| 3C-3 | marching 20 deg | 82.5 %; error 7.2 / 9.6 | 90 % | reported |
| 3C-3 | marching 35 deg | 100.0 %; error 9.7 / 13.7 | 90 % | reported |
| 3C-3 | marching 50 deg | 100.0 %; error 10.4 / 15.2 | 90 % | reported |
| 3C-4 | squat, beyond band | 2.8 % (occlusion 1.9, combined 3.7; slow 1.7, normal 3.3, fast 3.5) | 5 % | pass |
| 3C-4 | squat, kept share | 74.2 % of 955 matched, 960 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | shoulder-abduction, beyond band | 4.8 % (occlusion 2.2, combined 7.3; slow 2.5, normal 4.6, fast 7.2) | 5 % | pass |
| 3C-4 | shoulder-abduction, kept share | 74.6 % of 958 matched, 960 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | marching, beyond band | 8.1 % (occlusion 5.4, combined 11.0; slow 2.1, normal 5.8, fast 18.5) | 5 % | **FAIL** |
| 3C-4 | marching, kept share | 75.3 % of 867 matched, 960 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-5 | squat, false change | 0.8 % (1 of 120; full 0.0, limited 1.7) | 5 % | pass |
| 3C-5 | squat, smallest detectable change | 3.0 deg | 4.5 | pass |
| 3C-5 | squat, true change of 9 deg found | 83.3 % | 80 % | pass |
| 3C-5 | squat, insufficient confidence | 16.7 % | 18.7 % | pass |
| 3C-5 | shoulder-abduction, false change | 0.0 % (0 of 240; full 0.0, limited 0.0) | 5 % | pass |
| 3C-5 | shoulder-abduction, smallest detectable change | 3.0 deg | 23 | pass |
| 3C-5 | shoulder-abduction, true change of 46 deg found | 90.0 % | 80 % | pass |
| 3C-5 | shoulder-abduction, insufficient confidence | 6.3 % | 5.8 % | **FAIL** |
| 3C-5 | marching, false change | 0.0 % (0 of 240; full 0.0, limited 0.0) | 5 % | pass |
| 3C-5 | marching, smallest detectable change | 5.0 deg | 17.5 | pass |
| 3C-5 | marching, true change of 35 deg found | 93.8 % | 80 % | pass |
| 3C-5 | marching, insufficient confidence | 5.8 % | 4.6 % | **FAIL** |
| 3C-6a | error shares, half A | half B | depth -8 | -9; shoulder and hip wobble 7 | 6; hidden joints 92 | 101; other 9 | 2; overlap 41 | 62 %; largest gap 8.6 | 5 points | **FAIL** |
| 3C-6b | reliable arm raises, combined set, 15 fps | median 2.19, 95th 6.72 deg | 7.5 | pass |
| 3C-6b | reliable arm raises, combined set, 30 fps | median 1.94, 95th 6.18 deg | 7.5 | pass |

# Attempt 2 development (seeds 141-172; three new mixed-rate conditions D1-D3, not U1 or U2)

Why attempt 1 fell short on the held-out block: the still-person limit had been developed at 30 frames per second only, and is weaker at 15-24.
1. One-sided spread and an 8-second memory of the resting joints: arm range broke (58 % beyond band). A bug: both arms shared one memory. Each side now has its own.
2. The person's spread goes on being learned while still, and only raises the limit.
3. Squat from the front uses the average of both knees ("the nearer leg" flipped from frame to frame).
4. The peak is fitted on the joints over a width that suits the movement. Noisy views: squat 1.4 %, arm 1.4 %, marching 5.3 % beyond band.
5. Limit 5 spreads for limbs watched separately, 4 for one stream. Still, 24 people, 675 min: squat 0.85, arm 0.21, marching 0.28 per 10 min.

Known cost: small marches (20 deg) are found less often (48 %, attempt 1: 75 %). Expected to miss: 10-degree squats, marching in noisy views, marching "insufficient confidence".

## Final development check
| Rule | Case | Result | Limit | |
|---|---|---|---|---|
| 3C-3 | found, squat and arm raise | 98.7 % | 95 % | pass |
| 3C-3 | range error, median / 95th | 0.99 / 4.39 deg | 1.7 / 7.5 | pass |
| 3C-3 | squat 10 deg | 83.8 %; error 1.3 / 6.4 | 90 % | **FAIL** |
| 3C-3 | squat 15 deg | 100.0 %; error 1.1 / 5.3 | 90 % | pass |
| 3C-3 | squat 20 deg | 100.0 %; error 1.2 / 5.2 | 90 % | pass |
| 3C-3 | squat 30 deg | 100.0 %; error 1.1 / 4.8 | 90 % | pass |
| 3C-3 | squat 40 deg | 100.0 %; error 1.2 / 4.7 | 90 % | pass |
| 3C-3 | shoulder-abduction 20 deg | 99.7 %; error 1.0 / 3.2 | 90 % | pass |
| 3C-3 | shoulder-abduction 30 deg | 100.0 %; error 0.9 / 3.6 | 90 % | pass |
| 3C-3 | shoulder-abduction 50 deg | 100.0 %; error 0.8 / 3.7 | 90 % | pass |
| 3C-3 | shoulder-abduction 70 deg | 100.0 %; error 1.0 / 4.0 | 90 % | pass |
| 3C-3 | marching 20 deg | 48.0 %; error 6.6 / 8.5 | 90 % | reported |
| 3C-3 | marching 35 deg | 98.5 %; error 7.7 / 12.5 | 90 % | reported |
| 3C-3 | marching 50 deg | 100.0 %; error 9.1 / 13.5 | 90 % | reported |
| 3C-4 | squat, beyond band | 2.6 % (occlusion 0.5, combined 4.7; slow 1.4, normal 3.5, fast 2.9) | 5 % | pass |
| 3C-4 | squat, kept share | 74.7 % of 569 matched, 576 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | shoulder-abduction, beyond band | 1.6 % (occlusion 1.4, combined 1.9; slow 0.0, normal 2.1, fast 2.8) | 5 % | pass |
| 3C-4 | shoulder-abduction, kept share | 74.7 % of 576 matched, 576 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | marching, beyond band | 6.6 % (occlusion 6.4, combined 6.9; slow 3.6, normal 5.4, fast 12.8) | 5 % | **FAIL** |
| 3C-4 | marching, kept share | 74.1 % of 487 matched, 576 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-5 | squat, false change | 1.4 % (2 of 144; full 0.0, limited 2.8) | 5 % | pass |
| 3C-5 | squat, smallest detectable change | 3.0 deg | 4.5 | pass |
| 3C-5 | squat, true change of 9 deg found | 81.9 % | 80 % | pass |
| 3C-5 | squat, insufficient confidence | 16.7 % | 18.7 % | pass |
| 3C-5 | shoulder-abduction, false change | 0.0 % (0 of 288; full 0.0, limited 0.0) | 5 % | pass |
| 3C-5 | shoulder-abduction, smallest detectable change | 3.0 deg | 23 | pass |
| 3C-5 | shoulder-abduction, true change of 46 deg found | 91.3 % | 80 % | pass |
| 3C-5 | shoulder-abduction, insufficient confidence | 5.6 % | 5.8 % | pass |
| 3C-5 | marching, false change | 0.0 % (0 of 288; full 0.0, limited 0.0) | 5 % | pass |
| 3C-5 | marching, smallest detectable change | 6.0 deg | 17.5 | pass |
| 3C-5 | marching, true change of 35 deg found | 92.4 % | 80 % | pass |
| 3C-5 | marching, insufficient confidence | 8.3 % | 4.6 % | **FAIL** |
| 3C-6a | error shares, half A | half B | depth -4 | -4; shoulder and hip wobble 10 | 5; hidden joints 92 | 93; other 3 | 7; overlap 13 | 16 %; largest gap 4.6 | 5 points | pass |
| 3C-6b | reliable arm raises, combined set, 15 fps | median 1.60, 95th 5.88 deg | 7.5 | pass |
| 3C-6b | reliable arm raises, combined set, 30 fps | median 1.34, 95th 3.80 deg | 7.5 | pass |
