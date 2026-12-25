# Identity P0: targeted recordings (about 25 minutes)

**Purpose:** reproduce the phone test's suspected wrong-person moments (about 3 s on today's camera, about 8 s on the
hybrid) on real video. The same files then go through the original upstream camera, our current camera and the
hybrid, so all three are compared on identical labelled recordings.
Background: `docs/camera-evidence/2026-12-25_identity-p0-investigation.md`.

These clips are **held out**: they are used to test a fix, never to tune one.

## Set-up (same as the two-person checklist)

- **Who:** P is the patient (you). H is the helper. H signs the consent note (two-person protocol, section 8).
- **Phone camera:**
  - front camera, Video, **1080p, 30 fps**, zoom 1×;
  - beauty, HDR and AI modes off;
  - phone upright on the floor, as for a session.
- **Tape marks:**
  - **P** at 2.5 m straight ahead;
  - **H-start** 1.5 m from the phone, out of the picture on P's right;
  - **H-end** out of the picture on P's left.
- **Clothing:** P in a bright top, H in a dark, different top. The last two clips repeat with **similar tops**.
- Leave the room as it normally is.

## Every clip

1. Press record.
2. P raises the right arm for 3 s, then stands still for 5 s.
3. Do the clip's action.
4. P stands still for 5 s, says "stop", then stop recording.
5. Name the file `id_<clip>_t<take>.mp4`.
6. Log one line: the clip, the take, and the times (from the phone's recording timer) when **H first enters the
   picture** and **H fully leaves it**.

**Record each clip three times** (takes 1–3). If anything goes wrong, say "bad take" and record it again.

## The clips

| Clip | P does | H does |
|---|---|---|
| I1 | Stands still | Walks **slowly** across **in front** of P, right to left (8–10 s to cross) |
| I2 | Stands still | The same, left to right |
| I3 | Stands still | Walks slowly across **behind** P |
| I4 | 10 slow squats, counting aloud | From rep 3, walks slowly across in front |
| I5 | Stands still | Walks in front, **stops directly in front of P for 5 s** (P fully hidden), then walks on |
| I6 | Stands still | Stands **half in front** of P (covering one side) for 5 s, then walks on |
| I7 | Stands still | Walks across in front at **normal speed** (about 3 s) |
| I8 | 10 slow squats | **Squats with P, close beside** (about 1 m away), all the way through |
| I9 | 10 slow squats | Out of the room (control: P alone, must be counted normally) |
| I10 | At rep 4 steps 1 m to the side, stays 3 s, steps back | Out of the room (control: the patient's own movement must not be rejected) |
| I1-sim | As I1 | As I1, both in **similar tops** |
| I8-sim | As I8 | As I8, both in **similar tops** |

**Optional, if there is time:** run the phone session page once more with a helper, so the new per-stretch counts
(walking behind / in front) are recorded.

## Afterwards

- Copy the files **by cable** into `C:\Users\kanch\kynex-lab\data\identity-p0-2026-12\`, with a photo of the log.
- Nothing goes to cloud, chat apps or Git.
- Tell Claude the folder is ready.
- **Truth labels:**
  - who is where comes from the marks (P stands on P's mark) plus your logged entry and exit times;
  - reps come from your counting aloud;
  - no model output is used as truth.
