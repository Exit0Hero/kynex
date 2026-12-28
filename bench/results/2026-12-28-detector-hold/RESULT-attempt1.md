# Detector identity hold, attempt 1: FAILS DH-3 (28 Dec 2026)

Module `artifacts/web/src/lib/identity-hold.ts` (not wired into the app). Boxes: NanoDet-Plus 320 recorded 25 Dec.

| Rule | Result |
|---|---|
| DH-1 | not run separately (attempt failed on DH-3 first; unit tests written for attempt 2) |
| DH-2 safety | **pass:** wrong-person frames reaching measurement outside swaps 196 → **2** (limit 19); reps involving the wrong person outside swaps 0; swaps 210 → 187 frames, 1 wrong rep as today |
| DH-3 no unnecessary refusal | **FAIL.** Real clips: labelled exact 28 → **20** of 36, total error 24 → **57**; same count on **76 %** of single-person clips (limit 97 %). Composites: background B 4 → 1 rep; reflection A 2 → 0, B 4 → 1; alone equal |
| DH-4 recovery | pass: median 1.0 s after the other person's last frame (crossings) |

**Why (development clips only):** on single-person clips the detector produces (1) a smaller second box inside the
patient's own outline (part of the same body), (2) an oversized box containing the patient, (3) small boxes on
nearby objects scored 0.3-0.5. Rule B (two boxes overlapping the patient) also fires on duplicate boxes of one person.
A mirror image is a confident, person-sized box. Per-clip holds: `attempt1-real-clip-holds.txt`.
