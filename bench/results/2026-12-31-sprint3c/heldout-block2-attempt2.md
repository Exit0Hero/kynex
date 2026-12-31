# Sprint 3C study, seeds 941-980 unseen (SIMULATED)

| Rule | Case | Result | Limit | |
|---|---|---|---|---|
| 3C-1 | squat, still person | 0.57 per 10 min (19 in 331 min; clean 0.0, noise 0.0, spikes 0.0, irregular 0.2, occlusion 0.0, combined 1.2, U1 1.7, U2 1.4) | 1 | pass |
| 3C-1 | squat, doubt or loss | 0 of 240 | 0 | pass |
| 3C-1 | shoulder-abduction, still person | 0.14 per 10 min (5 in 347 min; clean 0.0, noise 0.5, spikes 0.0, irregular 0.0, occlusion 0.5, combined 0.0, U1 0.0, U2 0.2) | 1 | pass |
| 3C-1 | shoulder-abduction, doubt or loss | 0 of 480 | 0 | pass |
| 3C-1 | marching, still person | 0.09 per 10 min (3 in 322 min; clean 0.0, noise 0.0, spikes 0.0, irregular 0.2, occlusion 0.0, combined 0.2, U1 0.2, U2 0.0) | 1 | pass |
| 3C-1 | marching, doubt or loss | 0 of 480 | 0 | pass |
| 3C-1 | unseen sets only, all exercises | 0.60 per 10 min | 1 | pass |
| 3C-2 | shoulder-abduction, resting side | 0.07 per 10 min (1 in 153 min) | 1 | pass |
| 3C-2 | marching, resting side | 0.22 per 10 min (2 in 90 min) | 1 | pass |
| 3C-3 | found, squat and arm raise | 99.0 % | 95 % | pass |
| 3C-3 | range error, median / 95th | 0.94 / 4.19 deg | 1.7 / 7.5 | pass |
| 3C-3 | squat 10 deg | 89.8 %; error 1.5 / 6.3 | 90 % | **FAIL** |
| 3C-3 | squat 15 deg | 99.3 %; error 1.3 / 5.4 | 90 % | pass |
| 3C-3 | squat 20 deg | 100.0 %; error 1.2 / 5.0 | 90 % | pass |
| 3C-3 | squat 30 deg | 100.0 %; error 1.3 / 4.6 | 90 % | pass |
| 3C-3 | squat 40 deg | 100.0 %; error 1.3 / 4.6 | 90 % | pass |
| 3C-3 | shoulder-abduction 20 deg | 99.2 %; error 0.8 / 3.1 | 90 % | pass |
| 3C-3 | shoulder-abduction 30 deg | 100.0 %; error 0.8 / 3.0 | 90 % | pass |
| 3C-3 | shoulder-abduction 50 deg | 100.0 %; error 0.8 / 3.3 | 90 % | pass |
| 3C-3 | shoulder-abduction 70 deg | 100.0 %; error 0.9 / 3.5 | 90 % | pass |
| 3C-3 | marching 20 deg | 55.2 %; error 6.7 / 8.5 | 90 % | reported |
| 3C-3 | marching 35 deg | 98.8 %; error 8.7 / 12.8 | 90 % | reported |
| 3C-3 | marching 50 deg | 99.9 %; error 9.8 / 14.1 | 90 % | reported |
| 3C-4 | squat, beyond band | 1.8 % (occlusion 0.9, combined 2.7; slow 0.9, normal 2.4, fast 2.0) | 5 % | pass |
| 3C-4 | squat, kept share | 74.8 % of 3808 matched, 3840 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | squat, unseen sets | 2.8 % beyond band | - | reported |
| 3C-4 | shoulder-abduction, beyond band | 1.2 % (occlusion 0.6, combined 1.8; slow 0.3, normal 0.7, fast 2.6) | 5 % | pass |
| 3C-4 | shoulder-abduction, kept share | 75.1 % of 3834 matched, 3840 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | shoulder-abduction, unseen sets | 1.7 % beyond band | - | reported |
| 3C-4 | marching, beyond band | 5.9 % (occlusion 4.0, combined 8.0; slow 2.8, normal 4.5, fast 11.3) | 5 % | **FAIL** |
| 3C-4 | marching, kept share | 74.9 % of 3316 matched, 3840 performed; hidden included 0 | 74 %; 0 | pass |
| 3C-4 | marching, unseen sets | 7.6 % beyond band | - | reported |
| 3C-5 | squat, false change | 2.0 % (11 of 560; full 0.4, limited 3.6) | 5 % | pass |
| 3C-5 | squat, smallest detectable change | 3.5 deg | 4.5 | pass |
| 3C-5 | squat, true change of 9 deg found | 80.5 % | 80 % | pass |
| 3C-5 | squat, insufficient confidence | 17.9 % | 18.7 % | pass |
| 3C-5 | shoulder-abduction, false change | 0.0 % (0 of 1120; full 0.0, limited 0.0) | 5 % | pass |
| 3C-5 | shoulder-abduction, smallest detectable change | 3.0 deg | 23 | pass |
| 3C-5 | shoulder-abduction, true change of 46 deg found | 87.4 % | 80 % | pass |
| 3C-5 | shoulder-abduction, insufficient confidence | 7.9 % | 5.8 % | **FAIL** |
| 3C-5 | marching, false change | 0.0 % (0 of 1120; full 0.0, limited 0.0) | 5 % | pass |
| 3C-5 | marching, smallest detectable change | 5.5 deg | 17.5 | pass |
| 3C-5 | marching, true change of 35 deg found | 91.7 % | 80 % | pass |
| 3C-5 | marching, insufficient confidence | 7.8 % | 4.6 % | **FAIL** |
| 3C-6a | error shares, half A | half B | depth -2 | -2; shoulder and hip wobble 4 | 6; hidden joints 94 | 91; other 5 | 5; overlap 23 | 12 %; largest gap 2.3 | 5 points | pass |
| 3C-6b | reliable arm raises, combined set, 15 fps | median 1.86, 95th 5.29 deg | 7.5 | pass |
| 3C-6b | reliable arm raises, combined set, 30 fps | median 1.28, 95th 4.46 deg | 7.5 | pass |
