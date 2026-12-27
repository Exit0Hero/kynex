# Calf-raise phone check, 27 Dec 2026 evening (file `calf-raise-2026-12-27T18-25`, kept on the laptop only)

**Tier:** PHYSICAL session, analysed by replay. The screen recording has not been received, so which movement was which
is NOT confirmed. Anything marked "probably" below is read from the joint positions only.

## Settings recorded in the file
- **The calf standing reference was OFF** (`calfStandingReference: false`). The `?camcr=1` link did not take effect.
  Likely causes: the link was opened before signing in, or an older link without it was used.
- **The model ran in the background worker** (`workerInference` with the device's own worker setting on, delegate
  `worker-gpu`). That device setting is left over from an earlier test. `?camworker=0` turns it off.
- **Timing:** about 20 fps, largest gap 53–101 ms per movement.

## What the app did
- **Decisions:** 15 counted and 1 refused ("not held", 203 ms).
- **Replay:** without the switch, the replay reproduces every decision exactly.
- **Movements spanning several raises:** two counted movements span 28–39 s and 40–69 s. In the joint trace these contain
  several separate rises (24.2, 29.1, 35.9 s; 42.9, 50.7, 55.8, 57.9, 62.6, 66.5 s), so raises were merged.
  - The standing level between them was not reached by the ankle reading.
  - The ankle point slid about 8 cm sideways at most rises, while the hips rose 6–7 cm and the ankle only 1–4 cm.

## Same session replayed with the fix on (`repLocalReference: "steadiest"`)
- **Movements:** the same movements are found; no decision changes.
- **Readings:** mostly 0.2–0.9 cm *lower* (for example 5.8 → 5.2 cm at 100.6 s; 5.9 → 4.8 cm on the refused movement).
- **Why lower:** in this session the resting level was not set above standing, unlike the earlier sessions. So the fix
  has no benefit here. Its gain is not general across set-ups.

## Camera moved at about 69 s
- **What the trace shows:** the feet drop about 8 cm in the picture while the head rises about 4.6 cm, and it stays so
  until the end. That is a change of camera position or tilt, not a body movement.
- **What the app did:** it kept counting. The step that lowers the resting level re-set the reference to the new picture.
- **False count?** No count came from the move itself (the feet moved down in the picture, the opposite of a raise).
- **Not identified:** a "lowered and put back" move was not found.
- **Not measured:** acceleration is not recorded, so the sensor idea could not be checked.

## Raise-vs-step rule (frozen, `bench/results/2026-12-27-calf-discrimination/CRITERIA.md`)
- **Kept:** 14 of the 16 movements the app decided on.
- **Rejected:**
  - **The counted movement at 104–109 s** (app: 159 %). The foot moved about 16 cm sideways or forward and back:
    *probably the step*, which the app counted.
  - **The refused movement at 96 s.** The ankle rose 5.9 cm but the hips did not rise: *probably the foot lift*, which
    the app did not count either.
- **D1–D4:** cannot be judged until the owner confirms which movement was which.

## Size separation (the original question)
- **Biggest raises:** three raises after the camera move read 8.7–8.8 cm (249–250 %) and stand apart. Their ankle rise is
  7.7–8.5 cm and hip rise 7.6–8.4 cm.
- **The rest:** every other counted raise reads 4.2–6.2 cm (119–178 %), above the 3.5 cm target. So "small" and
  "halfway" raises, if among them, were all counted as full range.
- **Which was which:** this needs the recording.

## Needed
- **The screen recording** of this session, or the order the movements were done in.
- **A repeat of the check with the fix actually on:**
  1. sign in first;
  2. open `?camdiag=1&camcr=1&camworker=0`;
  3. keep the phone still during the raises.
