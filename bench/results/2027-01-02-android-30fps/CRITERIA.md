# One controlled experiment: steady 30 pictures a second on Android. Rules fixed 2 Jan 2027, before any run

**Question.** If a phone is asked for "30 to 30" pictures a second, with automatic exposure left **on**, is the movement data better than at its usual changing rate?

**Why now.** The browser asked for 30 and got about 20 (closed 24 Dec). Forcing a short exposure gave 30, and stays forbidden. An Android app can set the allowed
*range of rates* and leave exposure automatic. That has not been tried.

**Only one thing changes:** the allowed range. Camera, picture size, model, person, place and light stay the same. Tool: `bench/android-fps` (own app, no internet permission,
saves numbers and body points, never pictures). It is not Kynex and changes nothing in Kynex. Counting is done afterwards with today's unchanged engine.

**Order.** usual, 30, 30, usual in one go, so that warming up affects both equally. Once in normal light, once in dim light. Each part: stand still, squats, heel raises.
Then 10 minutes of each setting for heat, starting from the same temperature (within 1 °C), unplugged, same brightness.
A helper counts each set and writes it down **before** anyone sees the app's count.

## Limits
| Measure | Pass |
|---|---|
| Phone offers 30 to 30 | yes. If not, the experiment ends there |
| New pictures a second, normal light | at least 28 in both parts |
| Results a second, normal light | not lower than usual |
| Camera to result, slowest 5 % | at most 5 ms worse than usual (only if the phone's camera clock allows it; otherwise picture-ready to result) |
| Body not found | at most 1 percentage point more than usual, in each light |
| Shake of the leg points while standing still | at most 10 % more than usual, in each light |
| Sets counted exactly | at least as many as usual, in each light |
| Extra counts | no more than usual |
| Heat after 10 minutes | battery rise at most 1 °C more than usual; Android heat level no higher; still at least 27 pictures a second in the last minute |
| Exposure | still automatic: the tool never sets it, and recorded values are reported |

**All must pass.** If only the dim-light rows fail, the result is "failed in dim light"; a light-dependent switch would be a new proposal, not a rescue.
One experiment, no second try with other settings. A part that is interrupted (call, app left) is repeated once and both are reported.

**What a pass would mean.** Only 16 sets, one person, one phone. A pass supports proposing a proper trial (40 or more sets, five exercises, two phones). It does not turn
anything on, and does not show that Kynex itself, which runs in a browser view, would gain the same.
