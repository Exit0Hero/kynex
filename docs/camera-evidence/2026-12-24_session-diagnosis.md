# 24 Dec 2026 physical session: lunge, neck side bend, sit-to-stand diagnosis

Source: the owner's test session of 24 Dec 2026 (test account, build 8f7e313-dirty, experimental engine), all ten
exercises. Data used: the saved results and the saved motion track (10 frames a second, 19 joints, 3D world points from
the pose model) read from the laptop's local database. No video or 2D points are saved with a session, so these findings
come from the 3D track only. Evidence tier: **PHYSICAL session, saved track (no independent ground truth)**; any count
below that is not the app's own comes from the same camera's points and is labelled a proxy. The owner's own counts
have not been received yet.

## Forward lunge: counting stopped after 73 s

Saved: 11 full reps. Left 6 (9.6 to 39.4 s), right 3 (47.6 to 60.6 s), left 2 (66.6 to 73.3 s), nothing after that until
the owner stopped at about 95 s. No tracking loss was recorded.

What the track shows:
- No gap: after 73 s the frames are live (no repeated frames beyond normal), so this was not lost tracking.
- At about 63 s the owner turned round (the left-to-right ankle depth difference flips from -0.21 m to +0.20 m), still
  side-on (shoulder turn 64 to 81 degrees to the camera).
- After 73 s the owner kept lunging properly: both knees bend to 75 to 93 degrees at 75, 81 and 87 s, returning to
  171 to 175 degrees in between. In all three the left ankle is the forward one (ankle offset +0.66 to +0.73 m), the same
  as the two counted reps after the turn. So the uncounted lunges were all on the left leg, which had already reached its
  8 (6 + 2) by 73.3 s.
- The screen counts each leg up to the target (L 8 · R 3 shown), but the engine itself does not stop at the target: it
  saved no rep at all after 73 s, so it did not detect these lunges. The cause inside the engine can't be decided from the
  3D track. The engine decides with 2D points and visibility, which aren't saved. Candidates (not yet proven):
  near-side continuity holding the old near leg after the turn-round (the side switch is blocked while a cycle is active),
  or the hip-drop corroboration on the new near side.
- Next step: the Movement Lab recording (2D points and visibility, with video) and, for the real patient camera, the
  opt-in diagnostics added in a5527c4 (`?camdiag=1`, test accounts), which replay exactly.

## Neck side bend: is 18 to 25 degrees real?

Saved: 0 full, 6 partial, peaks 18 to 26 degrees against a goal of 35; faults shoulder-hike 1, head-turning 2.

Comparison of two readings from the same 3D track:

| Reading | One side | Other side |
|---|---|---|
| Ear line to horizontal | -21 to -23 deg | +37 to +44 deg |
| Shoulder line to horizontal (same moments) | -6 to -8 deg | +11 to +17 deg |
| Head relative to shoulders | -14 to -18 deg | +24 to +28 deg |
| App peaks | 18 to 26 deg (by rep) | |

The head-relative-to-shoulders reading agrees with the app's peaks. Much of the ear-line tilt to one side came with the
shoulders tilting too (the trunk leaned sideways, consistent with the shoulder-hike flag). So the app's number agrees with
another reading from the same points. It does not prove the points are right. Whether the pose model under-reads the
true head tilt needs an outside check: recording 2 (still 10 s, then side bends, Movement Lab, with video) lets the ear
line in the video frames be compared with the model's points. **No threshold changed.**

## Sit-to-stand: tracking interruptions

Saved: 5 full reps (19.9, 32.1, 37.9, 43.0, 49.0 s), 2 tracking losses totalling 4.3 s, stopped at 70 s.

Proxy count from hip height above the ankles in the track (same camera; not ground truth): 8 stand-ups, at 11.7, 19.8,
26.2, 32.2, 38.6, 44.2, 49.5 and 60.3 s. The three not counted:
- 11.7 s: before the counting start, most likely (start signal).
- 26.2 s: during the rise the leg points jump (thigh and shin lengths vary by 22 to 26 cm within 3 s; shoulder turn
  briefly reads 4 to 9 degrees in a side view, the shoulders collapsing onto each other). Pose-model breakdown with the
  chair and the far leg hidden.
- 60.3 s: straight after a 2.5 s stretch of repeated frames (55 to 57.5 s, no pose), so the rise came while the
  engine was reacquiring.
No false rep: every saved rep matches a proxy stand-up.

## Skeleton jitter (owner report)

Not measured from this session: the saved track is the measurement pose at 10 frames a second, not what was drawn. Standing
still (lunge 3 to 8 s) the 3D thigh length varies by 3 to 4 cm; during movement 10 to 30 cm (sit-to-stand up to 34 cm),
which is pose-model point jumping, not drawing. Display jitter needs the Movement Lab recording (raw 2D points per frame)
or the new opt-in diagnostics. The display-scale smoother rejected on 22 Dec is not being retried.

## Physical test 1 (24 Dec, afternoon): lunges in the real patient camera with diagnostics

Source: opt-in diagnostics from the session camera (201 s, 2842 frames, 960x1280, GPU, about 14 frames a second) plus
the owner's screen recording. Tier: **PHYSICAL**. Owner's own count not yet received; the hip-dip count below is a proxy
from the same camera.

- Counted 15 lunges, 2 marked uncertain ("no forward step seen"). Proxy hip dips while counting: 20.
- The three left-leg-only lunges at the end were all counted (left 13 to 15): the stall of the morning session did not
  recur.
- **All three missed lunges (62.3, 79.1, 174.4 s) and one uncertain (138 s) fall on no-pose gaps of 0.9 to 1.2 s**: the pose
  model returned no person at all, mostly while rising from the bottom, with a bright doorway behind. On return the
  subject guard requires a fresh readiness check after any gap of 1 s or more (13 Dec re-acquisition criteria), the tracker
  drops the rep under way and asks for the start position again ("not yet in the starting position").
- Side attribution in the first block read R, L, R, R, R, L against an intended L, R, L, R, L, R (owner to confirm what
  was done); the second block read L, R, L, R, L, R.
- Live coaching worked on the phone ("Keep your front knee above your ankle", red skeleton) but coloured the head, trunk
  and whole leg. Fixed in 316ed51 (red on the affected segment only).

Stationary and moving jitter (same file; pixels in the 960x1280 camera image, frame to frame):

| Window | Joint group | Median | 95th percentile |
|---|---|---|---|
| Standing still, 9.5 s | near side (shoulder, hip, knee, ankle) | 1 to 2 px drawn | 4 to 12 px |
| Standing still | far side (hidden) | 2 to 5 px drawn | 13 to 19 px |
| Lunging | ankles | 5 to 8 px | 100 to 148 px |

The lunging spikes are left/right leg label swaps by the pose model (left ankle x 0.70 -> 0.30 -> 0.75 in three frames at
62.2 s). The drawing smoother passes them through (drawn about equal to raw at the 95th percentile). The existing limb-swap
guard is off in the app.
