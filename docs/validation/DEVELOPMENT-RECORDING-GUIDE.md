# Recording guide for the new participant (development recordings)

**Why:** to work on the missed movements we need recordings that show them. We have none with feet just inside the picture, calf raises or ordinary arm raises.
**These are for development, so we may tune on them.** This person can therefore **not** be in the independent test later. Never mix them with the locked 45.

**Before filming**
- Healthy adult volunteer, no pain or injury, not a patient. Consent signed first: `CONSENT-DRAFT.md` **still needs the owner's approval**.
- A helper is present. Stop at once for pain, dizziness or loss of balance. Keep a wall or chair within reach for calf raises. Rest whenever wanted.
- Plain fitted clothes, shoes on, one person in the picture, bright even light.

## Setting up (10 minutes)
1. **Phone A** (main): upright (portrait) on a tripod, level, lens 1.0 m high, 3.0 m from a tape mark. Normal camera app, 1080p, 30 pictures a second, no zoom, no filter.
2. **Phone B** (if available): same height and distance, at right angles to phone A. Start both, then clap once so that they can be lined up.
3. Tape lines on the floor at 0, 20, 40, 60 and 90 degrees. 0 = facing phone A, 90 = side-on.
4. Head and feet inside the picture, with a hand's width of floor below the toes. For part 2, tilt phone A upwards a little to move the feet down.

## Every clip
- Start recording, say the clip number, stand still for 3 seconds (not in part 4), do the movement, stand still for 3 seconds, stop.
- **Choose a different number between 4 and 12 each time. Say nothing about it on the recording.** The helper counts and writes down complete and incomplete movements.
- Normal speed and normal depth, unless the table says otherwise.

| Clip | What | How |
|---|---|---|
| **Part 1. Normal** | | |
| 1 | Squat | Facing the phone |
| 2 | Forward lunge, alternate legs | Side-on |
| 3 | Calf raise | Side-on |
| 4 | Arm raise to the front | Side-on |
| 5 | Arm raise to the side | Facing the phone |
| **Part 2. Feet low in the picture** | | |
| 6, 7, 8 | Squat | Floor visible below the toes: about 10 %, then 6 %, then 3 % of the picture height |
| 9 | Calf raise, side-on | About 5 % below the toes |
| 10 | Squat | Toes cut off, ankles visible. **Must not be counted** |
| 11 | Squat | Whole feet cut off. **Must not be counted** |
| 12 | Squat | Start well placed, step forward until the feet are out for 2 seconds, step back, go on |
| **Part 3. Angle** | | |
| 13, 14, 15, 16 | Calf raise | 0, 45 and 90 degrees, then from behind |
| 17 to 21 | Arm raise to the front | 0, 20, 40, 60 and 90 degrees |
| **Part 4. No still start** | | |
| 22 | Squat | Begin the moment recording starts |
| 23 | Squat | Walk in and begin without stopping |
| 24 | Arm raise to the front, side-on | Begin the moment recording starts |
| **Part 5. Nothing to count, 1 minute each** | | |
| 25 | Walk in, stand, turn, walk out | |
| 26 | Sit down on a chair and stand up, several times | |
| 27 | Reach up, pick something up from the floor | |
| 28 | Adjust the phone, step back, adjust again | |
| 29 | Shift weight, rock on the heels, step on the spot | |
| 30 | Talk, drink water, stretch the arms freely | |

30 clips, about 75 minutes with rests and set-up. **If time is short: 1, 3, 4, then 6 to 11, 13 to 21, 25 to 29.**

## Count sheet (the helper fills it in straight after each clip, before any app or Claude sees the clip)
| Clip | Complete | Incomplete | Anything unusual |
|---|---|---|---|
| | | | |

## Afterwards
1. Copy by USB cable to a new folder `kynex-lab/data/dev-recordings-<date>/`. Names: `P01-clip06-A.mp4` (person number, clip, phone). No names of people.
2. Nothing goes to WhatsApp, Google Drive, GitHub or any online service. Delete from the phones once the copy has been opened and checked.
3. Keep the signed consent apart from the videos.
4. Claude enters the files in `bench/data-split.json` as **development** and records their fingerprints before any run.

**Accepted if:** every clip opens, is portrait and about 30 pictures a second; the set distances in clips 6 to 11 are right when measured; every clip has a count; two people agree on the count, or a third settles it.
