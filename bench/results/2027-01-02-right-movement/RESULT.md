# Right movement: result (2 Jan 2027)

Evidence: body points and video of other people's recordings (RECORDED VIDEO). No phone test, no patients. Rule frozen in `a28eefd6` before any unseen person was opened, run once.
Data: prehabilitation set (Zenodo 19866202, CC BY 4.0) and MM-Fit (Zenodo 7672767), whose authors supply the rep counts. Body-point sets have no visibility values, so they test the movement logic, not the camera.

## People never used before (6 + 4)
| Movement done | Today | New | True |
|---|---|---|---|
| Marching, counted as marching | 120 | 120 | 121 |
| Lunges, counted as lunges | 28 | **38** | 40 |
| Squats, counted as squats | 52 and 35 (+5 shallow) | the same | 40 in the second set (MM-Fit); the first was not counted by hand |
| Lunges counted as squats | 39 | **2** | 0 |
| Squats counted as marching | 186 | **0** | 0 |
| Side leg raise counted as side walking | 90 | **0** | 0 |
| Squat with arms up, counted as side arm raise | 110 | **6** | 0 |
| Overhead press counted as side arm raise | 8 | **1** | 0 |
| Marching counted as lunge | 0 | 0 | 0 |

All wrong counts, full and shallow, in the eight exercises with a check: 1,005 to **184 (82 % fewer)**.

## Against the limits
| | Result | |
|---|---|---|
| R1 no genuine loss, development | 204 movements in 40 recordings unchanged | Passed |
| R2 at least 80 % fewer wrong counts, full and shallow | Development 77 % (1,009 to 230, lunge and marching rules on in both); unseen people 82 % | **Missed narrowly** in development |
| R3 marching as lunges 0; lunges kept | 0; 43 of 43 | Passed |
| R4 marching 95 %; leg raises as steps at most 1 each | 127 of 135 (94 %); 2 for one person | **Missed narrowly** |
| R5 the same on unseen people | marching 99 %, leg raises 0, but one person lost 2 lunges that today's engine counts (one as shallow) | **Missed** |

`rightMovement` itself lost nothing. The two lost lunges come from `lungeAnyView`: the front foot is at the edge of the picture, and the pose model draws the feet together in most of the deep part. Not tuned: that rule has had its corrections. Both attempts are used.

## Still counted wrongly (no check yet)
Full counts on unseen people. Lunges as sit-to-stand 21, hamstring curl 21, hip extension 16, side leg raise 14. Raised arms as shoulder shrug 35 and lower-traps wall band 121. Star arms and squats with arms up as side walking 55. Step-and-punch as trunk rotation 35. Most of these exercises have no genuine recording, so a check could not be shown to keep real repetitions.

## Measurement
In 32 of 70 lunges the engine reported the back knee, because it takes the knee that bends more. `observations.frontKnee` now gives the front knee separately (typically 12 degrees different, at most 45). There is no reference angle, so this is a clearer definition, not proven accuracy. Ankle-only leg swaps: 32 of 6,151 pictures. `limbSwapRestore` repaired none of 5 recordings and lost one repetition; it stays off.

## Decision
`rightMovement` stays **off for everyone**. `lungeAnyView` and `marchOneLeg` are on for test accounts only, as the owner approved. Patients unchanged.
