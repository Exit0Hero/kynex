# Calf-raise phone check with the standing reference on, 28 Dec 2026 (file `calf-raise-2026-12-28T07-13`, laptop only)

**Tier:** PHYSICAL session, analysed by replay. No screen recording or order of movements yet, so whether each movement
was a full, halfway or small raise is NOT confirmed.

## Settings recorded in the file
- `calfStandingReference: true`: the fix was on.
- **Inference:** on the main thread (GPU), not the worker.
- **Frames:** 1558 over 81 s, about 19 fps.
- **Phone:** Android 10, Chrome 159, front camera 960×1280, side view.

## Decisions
- **Phone:** 15 counted and 1 refused (54.9 s, knee bent, 80 % of target).
- **Replay with the fix:** reproduces all 16 decisions exactly.
- **Replay without the fix:** 12 counted and 4 refused.

The fix changed 5 decisions:

| Start (s) | Without fix | With fix |
|---|---|---|
| 24.5 | refused, 5.1 cm, held 369 ms | counted, 6.6 cm, held 521 ms |
| 27.8 | refused, 3.3 cm (94 %), held 100 ms | counted, 4.0 cm, held 425 ms |
| 31.2 | refused, 2.9 cm (83 %), held 0 ms | counted, 4.1 cm, held 686 ms |
| 34.8 | refused, 3.1 cm (90 %), held 178 ms | counted, 4.2 cm, held 652 ms |
| 54.9 | counted, 3.7 cm (105 %), knee bent | refused, 2.8 cm (80 %), knee bent |

The other 11 movements are counted either way. Their readings move by −0.4 to +1.5 cm.

## The open question
The movements at 27.8, 31.2 and 34.8 s are the smallest in the session.
- **Shape:** quick (0.7–1.1 s) and evenly spaced.
- **Size:** they reach 2.9–3.3 cm without the fix and 4.0–4.2 cm with it.
- **If they were deliberate halfway or small raises,** the fix made the app count raises it should refuse.
- **If they were full raises,** the fix corrected an under-count.

This cannot be settled without the order of movements. Until it is, this session neither supports nor rejects the fix.

## Raise-vs-step rule (frozen)
- **Kept:** 14 of the 16 decided movements.
- **Rejected:** 31.2 and 34.8 s. The foot tipped 11.1°, just under the rule's 12°. This is consistent with smaller raises.
- **Other movements:** nothing in the session looked like a step or a foot lift. Sideways foot travel during every
  movement was at most 0.01 of the shin length, and the hips rose with the heels every time (1.0–2.1 × the ankle rise).

## Camera
- **Steady:** the feet and head stayed within 0.03 of the picture height throughout.
- **One shift:** at about 70 s the person moved about 6 % of the picture width sideways, between movements. It is not
  part of a counted movement.

## Decision
- **For patients:** the fix stays off.
- **Evidence so far:** one session where it gave no benefit (27 Dec) and this one, where its gain is unconfirmed.

## Owner answer (28 Dec 2026)
- **The owner confirmed** that the raises at about 28–35 s were full raises.
- **For the fix:**
  - In this session it changed 3–4 full raises from refused to counted, so without it the app under-counted.
  - It still read those raises at only 4.0–4.2 cm, against 5–6.6 cm for the other full raises. Full raises are not read
    at a consistent size in centimetres.
  - The fix stays off for patients until the owner decides. Turning it on is a change to the patient engine.
- **For the raise-vs-step rule:** it failed D1 (`bench/results/2026-12-27-calf-discrimination/RESULT-attempt1.md`).
- **Not labelled:** whether the 54.9 s movement (knee bent, refused with the fix) was meant to count.

## Follow-up phone check (28 Dec, 07:45)
- **Session:** small, halfway and full raises, with a screen recording.
- **Result:** fails the pre-set rules (P2, P4). See `bench/results/2026-12-27-calf-reference/RESULT-phone-check.md`.
