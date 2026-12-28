# Calf standing reference (attempt 3), phone check of 28 Dec 2026: FAILED P2 and P4. Switch stays OFF for patients.

## Session
- **File:** `calf-raise-2026-12-28T07-45` and a screen recording, kept on the laptop only.
- **Settings:** fix on, worker off, 156 s, about 20 fps.
- **Recording:** lines up with the file (video = file time − 4.8 s, from the on-screen counter).

**Labels:**
- **Order:** the owner stated it on 28 Dec: "Small, halfway, full".
- **What the recording shows:**
  - 24–44 s: six lower raises. The one at 40.5 s barely lifts the heel; the engine logs it as a small movement.
  - 47–95 s: seven raises with clearly higher heels.
  - From about 98 s: a split stance (one foot forward), then walking.

**Mapping used, by the stated order:**
- **Small:** the first three lower raises (24.0, 27.6, 33.1 s).
- **Halfway:** the rest of the lower raises (37.6, 40.5, 42.8 s).
- **Full:** 46.9–93.5 s, seven raises. More than the planned three; all are used as full.
- **Not judged:** the movements after 98 s (99.8, 105.0, 109.3 s counted). They are unlabelled.

| Start (s) | Label | Phone (fix on) | Replay, fix on | Replay, fix off |
|---|---|---|---|---|
| 24.0 | small | **counted** 4.4 cm | counted 4.4 | counted 4.5 |
| 27.6 | small | refused (hold) | refused 3.1 | refused 3.2 |
| 33.1 | small | **counted** 85.1 % | refused 84.9 % | counted 3.7 |
| 37.6 | halfway | refused | refused 2.8 | counted 3.8 |
| 40.5 | halfway | small movement | small 1.4 | small 1.4 |
| 42.8 | halfway | counted 3.7 cm | counted 3.7 | counted 4.1 |
| 46.9–93.5 | full ×7 | all counted, 5.0–7.2 cm | all counted | all counted, 5.6–8.1 |

## Rules frozen in `CRITERIA-phone-check.md` (0349125)
- **P1, every full raise counted: PASSED.** 7 of 7.
- **P2, no small raise counted: FAILED.** 2 of 3 counted on the phone (24.0 and 33.1 s).
- **P3, at most one halfway counted: PASSED.** 1 of 3 (42.8 s).
- **P4, replay reproduces the phone: FAILED.** One decision differs. The 33.1 s raise is 85.1 % on the phone and 84.9 % in
  the replay, against the 85 % line.
- **P5, every full higher than every small: PASSED.** Smallest full 5.0 cm, largest small 4.4 cm.

**Without the fix** the same session fails P2 (2 small counted) and P3 (3 halfway counted). So the fix was better here,
but it did not pass.

## What this shows
- **The overlap:** small and halfway raises read 2.8–4.4 cm. That sits on both sides of the 3.5 cm target, so they cannot be
  refused reliably by the reading.
- **Full raises read well apart** (5.0–7.2 cm with the fix).
- **The 3.5 cm target:** changing it is a clinical decision and needs a physiotherapist. It is not changed here.

## Limits
- **The mapping:** it follows the stated order, with six lower raises and seven higher ones rather than 3/3/3. If the
  owner meant a different split, it must be redone.
- **The labels:** the recording and the readings come from the same session. The labels come only from the owner's
  order, not from the app.

## Decision
- **The switch `calfStandingReference`:** stays off by default and remains available to test accounts with `?camcr=1`.
- **No fourth attempt** without the owner's approval.
