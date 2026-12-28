# Whole-rep check: phone test protocol (prepared 29 Dec 2026, before any phone result)

For the owner, on their own phone, with a **test account** (the check is on by default for test accounts only; real
patients are unchanged). About 25 minutes with one helper. Evidence tier: PHYSICAL. This is a test, not clinical use.

## Before you start
1. Phone on charge, Chrome, screen brightness up; laptop app running (Claude starts it and gives you the link).
2. Open the link with these test switches added to the end: `?camdiag=1&camwr=1`
   - `camdiag=1` records camera diagnostics (no video, no photos; times, decisions and skeleton points only).
   - `camwr=1` makes sure the whole-rep check is on even if an older setting turned it off.
3. Sign in with a **test number** only. Start a session with **Squat** (and, if time allows, **Shoulder abduction**).
4. Start a **screen recording** on the phone for the whole session (it lets Claude check what really happened; it stays
   on your phone and laptop and is never uploaded anywhere).
5. Prop the phone at hip height, 2-3 m away, whole body in view, plain background if possible.

## The routine (say the part number out loud at the start of each part; the screen recording keeps it)
| Part | What you do | What it measures | Truth to note |
|---|---|---|---|
| 1. Normal | 10 slow full squats, alone | rep accuracy, angle, **false discards** | you did 10 |
| 2. Normal, quicker | 10 squats at your normal pace, alone | the same at speed | 10 |
| 3. Brief interruption | 5 squats; on squats 2 and 4, wave a hand across the camera (or helper briefly blocks it) at the bottom | discarded when tracking breaks | which reps were blocked |
| 4. Interruption at the start | 5 squats; on squat 3, block the camera just as you start going down | the attempt-2 fix | which rep |
| 5. Step out and back | 3 squats, step fully out of view for 5 s, come back, wait for the start, 3 squats | recovery after a break | 6 |
| 6. Someone enters | you do 6 squats; during squats 3-4 the helper walks slowly across **behind** you, then **in front** | wrong-person risk | which reps the helper overlapped |
| 7. Same-spot swap | you do 2 squats, step aside; helper steps into your exact spot and does 2 squats; you swap back and do 2 | the swap case | who did which reps |
| 8. Smooth swap (known risk) | as 7, but swap **in one smooth move without leaving the picture** (helper slides in as you slide out) | the open H1 risk | who did which reps |
| 9. Exercise change | finish, start **Shoulder abduction**, 6 raises alone | nothing carries over | 6 |

At the end of each exercise, tap **Save camera diagnostics** (bottom of the camera screen) and send Claude the file
(it lands in Downloads, named `kynex-camera-diag-...`), together with the screen recording.

## What Claude will report from the files (rules fixed now)
| Measure | How | Pass mark |
|---|---|---|
| Rep accuracy, parts 1, 2, 5, 9 | counted vs your truth | every rep you did alone counts (no more than 1 miss in 32) |
| False discards | discarded movements in parts 1, 2, 5, 9 | **0** |
| Interruptions, parts 3-4 | blocked reps discarded, others counted | every blocked rep discarded; every clean rep counted |
| Wrong person, parts 6-7 | helper's reps counted as yours | **0** |
| Smooth swap, part 8 | helper's reps counted | **reported only** (expected to fail; it is the open risk) |
| Angle (ROM) | each counted rep's depth, check off vs on by replaying the same file | identical for the same rep |
| Skeleton latency and steadiness | from the diagnostics file (camera-to-result time, still-standing wobble) | no worse than the 25 Dec phone figures (about 40 ms, 0.0021) |
| Patient experience | your notes: was the "Tracking was interrupted" line clear, too frequent, frustrating? | your judgement |

## Notes
- The message after a discarded movement is **text only, no voice** (no Fola recording exists for it yet). If you want
  it spoken, the line needs a Fola recording approved by ear first.
- Nothing from this session goes into patient records: test accounts only.
- If anything feels unsafe or confusing, stop and note the time.
