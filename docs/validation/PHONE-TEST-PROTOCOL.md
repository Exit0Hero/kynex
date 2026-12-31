# Phone test protocol (engineering validation)

31 Dec 2026. **Nothing here has been run.** It answers: does the camera, and the skeleton drawn on it, work well enough on real phones?
It does not say whether an angle is medically right; that is `CLINICAL-VALIDATION-PROTOCOL.md`. The limits are fixed now, before any result.

**Who:** the owner and one helper. **Time:** about 2.5 hours for the first phone, half of it the long session.
**Privacy:** test account, adults who agree. Recordings and diagnostics files stay off GitHub and off any outside service.

## Before you start
- **Phones:** the iQOO Neo 9 first; then a low-cost Android and an iPhone.
- **Also needed:** a second phone that films at 240 pictures a second, a tripod, tape, a lamp you can dim, a light meter app, and a room thermometer.
- Charge to 80-90 %, unplug, close other apps, brightness 50 %, battery saver off, phone rested 30 minutes. Write down the room temperature.
- Phone upright at hip height, 2.5 m away (tape on the floor), front camera.
- Open the test app with `?camdiag=1` once. It then saves the time of every picture through each step. Save the file after every run and name it after the test: `phone-T1-run1`.

## Comparing two skeletons fairly
The new skeleton is **not in the app** and won't be until the owner approves a design. So:
- **Now (stage 1):** the same recorded movements are replayed on the phone, with today's skeleton and with Concept D. This compares drawing time and looks only.
- **After approval (stage 2):** D sits behind a switch for test accounts, and T1-T9 are done in pairs: same phone, person, clothes, light and spot, back to back. Order today, D, D, today, so a warming phone doesn't favour either. Rest 10 minutes between runs.

## Tests
| # | Test | How | Record | Pass |
|---|---|---|---|---|
| T1 | **Camera delay** | Squat 10 times, `camdiag` on | camera to result, middle and 95th percentile | middle at most 50 ms, 95th at most 90 |
| T2 | **Skeleton delay** (what the eye sees) | Film the screen and the real arm together at 240 a second; 10 quick arm raises. Count pictures between the arm starting and the drawn arm starting | 10 delays | middle at most 120 ms; D at most 10 ms more than today's |
| T3 | **Pictures a second** | 2 minutes of squats | middle, and the slowest 5 % | at least 24; slowest 5 % at least 15; D within 1 of today's |
| T4 | **On the joint** | Stickers on shoulder, elbow, hip, knee and ankle. Hold 5 positions; screenshot each | distance from the sticker to the drawn joint, as a share of trunk length | middle at most 5 %, 95th at most 10 %; both skeletons the same (they use the same points) |
| T5 | **Shake when still** | Stand still 60 s, arms down, 3 times | spread of each drawn joint | at most 0.5 % of trunk length; D no worse |
| T6 | **Shake when moving** | 10 slow and 10 quick squats | sudden back-and-forth jumps; does it overshoot at the bottom? | at most 1 visible jump in 20; D no worse |
| T7 | **Hidden and back** | (a) hand behind back 5 s, (b) chair in front of the legs 5 s, (c) step out 5 s and return, (d) palm on the lens 3 s. 5 times each | is anything drawn for the hidden part? time until it returns; reps wrongly counted | nothing invented; back within 1 s for (a), (b), 3 s for (c), (d); 0 wrong reps |
| T8 | **Low light** | 300, 100, 50 and 20 lux, 10 squats each | reps right, pictures a second, joints lost, was the "too dark" message shown | 300 and 100: all right. Below that: a clear message or right counts, never confident wrong ones |
| T9 | **Long session** | 30 minutes without a break: 6 blocks of 5 minutes, squat, arm raise, march | battery and phone temperature every 5 minutes; T1 and T3 values per block; crashes, freezes | no crash or freeze over 3 s; last block within 20 % of the first; battery at most 12 % |
| T10 | **Heat** | During T9 | Android: battery temperature in the phone's own service screen or a battery app. iPhone: touch and any warning | at most 43 °C, no phone warning; if it slows, at which minute |

Battery for the drawing alone: repeat T9 with D (stage 2), next day, same start charge. D may use at most 1 % more.

**Mandatory stops:** the phone shows a heat warning, or is too hot to hold; the person feels unwell, in pain or dizzy.

## Results
Fill in `templates/phone-results.csv`, one line per run. Write a failure as a failure. **Two attempts per item at most**; a repeat because of a set-up mistake is
written down with the reason. A test that was not done says "not done".

## Going on
- **Use by test accounts:** T1, T3, T7, T8, T9 pass on the first phone.
- **Wider test use:** all pass on three phones, one of them an iPhone.
- **Real patients:** never from this protocol alone.
