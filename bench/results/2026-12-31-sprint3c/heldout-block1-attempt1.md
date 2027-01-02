# Sprint 3C study, seeds 901-940 unseen (SIMULATED)

| Rule | Case | Result | Limit | |
|---|---|---|---|---|
| 3C-1 | squat, still person | 0.30 per 10 min (10 in 331 min; clean 0.0, noise 0.0, spikes 0.0, irregular 0.0, occlusion 0.0, combined 0.7, U1 1.0, U2 0.7) | 1 | pass |
| 3C-1 | squat, doubt or loss | 0 of 240 | 0 | pass |
| 3C-1 | shoulder-abduction, still person | 2.05 per 10 min (71 in 346 min; clean 0.0, noise 1.2, spikes 0.5, irregular 0.2, occlusion 1.2, combined 4.6, U1 3.2, U2 5.5) | 1 | **FAIL** |
| 3C-1 | shoulder-abduction, doubt or loss | 0 of 480 | 0 | pass |
| 3C-1 | marching, still person | 0.75 per 10 min (24 in 322 min; clean 0.0, noise 0.0, spikes 0.0, irregular 0.0, occlusion 0.0, combined 1.7, U1 2.2, U2 2.0) | 1 | pass |
| 3C-1 | marching, doubt or loss | 0 of 480 | 0 | pass |
| 3C-1 | unseen sets only, all exercises | 2.48 per 10 min | 1 | **FAIL** |
| 3C-2 | shoulder-abduction, resting side | 0.46 per 10 min (7 in 154 min) | 1 | pass |
| 3C-2 | marching, resting side | 0.33 per 10 min (3 in 90 min) | 1 | pass |
| 3C-3 | found, squat and arm raise | 98.9 % | 95 % | pass |
| 3C-3 | range error, median / 95th | 1.06 / 4.35 deg | 1.7 / 7.5 | pass |
| 3C-3 | squat 10 deg | 86.5 %; error 1.4 / 5.6 | 90 % | **FAIL** |
| 3C-3 | squat 15 deg | 99.8 %; error 1.3 / 5.3 | 90 % | pass |
| 3C-3 | squat 20 deg | 100.0 %; error 1.2 / 4.9 | 90 % | pass |
| 3C-3 | squat 30 deg | 100.0 %; error 1.2 / 4.7 | 90 % | pass |
| 3C-3 | squat 40 deg | 100.0 %; error 1.3 / 4.7 | 90 % | pass |
| 3C-3 | shoulder-abduction 20 deg | 100.0 %; error 0.8 / 3.3 | 90 % | pass |
| 3C-3 | shoulder-abduction 30 deg | 100.0 %; error 0.9 / 3.6 | 90 % | pass |
| 3C-3 | shoulder-abduction 50 deg | 100.0 %; error 1.0 / 4.0 | 90 % | pass |
| 3C-3 | shoulder-abduction 70 deg | 100.0 %; error 1.1 / 4.3 | 90 % | pass |
| 3C-3 | marching 20 deg | 76.8 %; error 6.6 / 9.5 | 90 % | reported |
| 3C-3 | marching 35 deg | 99.9 %; error 9.2 / 13.7 | 90 % | reported |
| 3C-3 | marching 50 deg | 100.0 %; error 10.3 / 14.9 | 90 % | reported |
| 3C-4 | squat, beyond band | 3.7 % (occlusion 1.8, combined 5.7; slow 2.0, normal 3.0, fast 6.2) | 5 % | pass |
| 3C-4 | squat, kept share | 74.5 % of 3824 matched, 3840 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | squat, unseen sets | 3.9 % beyond band | - | reported |
| 3C-4 | shoulder-abduction, beyond band | 4.5 % (occlusion 1.0, combined 7.9; slow 2.2, normal 3.6, fast 7.6) | 5 % | pass |
| 3C-4 | shoulder-abduction, kept share | 75.0 % of 3836 matched, 3840 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | shoulder-abduction, unseen sets | 3.6 % beyond band | - | reported |
| 3C-4 | marching, beyond band | 7.9 % (occlusion 5.2, combined 10.6; slow 3.2, normal 7.5, fast 13.8) | 5 % | **FAIL** |
| 3C-4 | marching, kept share | 75.4 % of 3506 matched, 3840 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | marching, unseen sets | 9.6 % beyond band | - | reported |
| 3C-5 | squat, false change | 2.7 % (15 of 560; full 1.1, limited 4.3) | 5 % | pass |
| 3C-5 | squat, smallest detectable change | 4.0 deg | 4.5 | pass |
| 3C-5 | squat, true change of 9 deg found | 80.9 % | 80 % | pass |
| 3C-5 | squat, insufficient confidence | 17.9 % | 18.7 % | pass |
| 3C-5 | shoulder-abduction, false change | 0.0 % (0 of 1120; full 0.0, limited 0.0) | 5 % | pass |
| 3C-5 | shoulder-abduction, smallest detectable change | 3.5 deg | 23 | pass |
| 3C-5 | shoulder-abduction, true change of 46 deg found | 88.0 % | 80 % | pass |
| 3C-5 | shoulder-abduction, insufficient confidence | 7.9 % | 5.8 % | **FAIL** |
| 3C-5 | marching, false change | 0.0 % (0 of 1120; full 0.0, limited 0.0) | 5 % | pass |
| 3C-5 | marching, smallest detectable change | 5.5 deg | 17.5 | pass |
| 3C-5 | marching, true change of 35 deg found | 90.3 % | 80 % | pass |
| 3C-5 | marching, insufficient confidence | 8.7 % | 4.6 % | **FAIL** |
| 3C-6a | error shares, half A | half B | depth 3 | -1; shoulder and hip wobble 10 | 11; hidden joints 81 | 86; other 6 | 4; overlap 18 | 25 %; largest gap 4.5 | 5 points | pass |
| 3C-6b | reliable arm raises, combined set, 15 fps | median 2.55, 95th 7.73 deg | 7.5 | **FAIL** |
| 3C-6b | reliable arm raises, combined set, 30 fps | median 1.96, 95th 5.40 deg | 7.5 | pass |
