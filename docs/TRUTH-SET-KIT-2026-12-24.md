# Truth-set kit: what the owner and physiotherapist need to do (24 Dec 2026)

Priority 1 of `docs/CAMERA-ARCHITECTURE-PLAN-2026-12-24.md` (approved 24 Dec 2026). Software can't produce this part.
It needs people, phones and a physio's judgement. Everything recorded is personal data: it stays off Git and off any
outside service, in a folder the owner chooses.

## 1. Rep timing labels (physiotherapist, about 2–3 hours)

- **What:** 30–40 short videos, a mix of the drive-library clips and the owner's recordings. The list is prepared by
  Claude, about 4 per exercise for the active exercises.
- **How:** watch each clip and, for every rep, write the time it starts, the deepest point, the time it ends, and
  whether it was full or partial. Add one line per clip for anything unusual. A plain spreadsheet is enough (columns:
  clip, rep, start, bottom, end, full/partial, note).
- **Why:** this is the first count not made by the app. It turns "27 of 36 clips exact" into a real accuracy figure.

## 2. Joint-angle check (physiotherapist plus one volunteer, about 1 hour)

- Follow the draft protocol `docs/camera-evidence/2026-12-14_physical-reference-protocol.md`: goniometer readings of
  knee, hip and shoulder angles at held positions, filmed by the app at the same time.
- The owner approves the protocol first. It has never been run.

## 3. Phones (owner, about 30 minutes per phone)

- At least one each: a low-cost Android, a mid-range Android (the iQOO Neo 9 counts), a recent high-end Android, and
  an iPhone.
- On each: one 10-minute session on the test app with `?camdiag=1`, front camera, then one with the back camera.
  Save the diagnostics file each time.

## 4. Volunteers (owner, with consent)

- 5–10 people of different heights, body types and clothing (loose and fitted), in at least one bright room and one dim
  room.
- Each does the same short set (squat, lunge, calf raise, one arm exercise, one neck exercise) on the test app, with a
  screen recording and a diagnostics file.
- Each volunteer signs a written consent naming what is recorded, where it is kept and when it is deleted.

## 5. Release gates (Claude prepares, the owner signs)

- Counting accuracy against item 1.
- Angle error against item 2.
- Speed and stability per phone from item 3.
- Fallback, crash and stall counts.
- The privacy check.
- A one-page sign-off listing what is proven and what is not.
