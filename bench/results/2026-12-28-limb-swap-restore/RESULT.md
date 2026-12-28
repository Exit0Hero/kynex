# H13 left/right restore: result, attempt 1 (28 Dec 2026)

Criteria: `CRITERIA.md` (01765a0, before code). Switch `limbSwapRestore` (code LR, test link `?camlr=1`), **off for
everyone**. d0263e5 is not reverted.

| Rule | Result | Numbers |
|---|---|---|
| S1 (9 Dec marks) | **pass** | swap set, patient setting: false reps 30 → **0** (mark 13); side errors 5.1 % → **0.0 %** (mark 1.9 %). `lsr-s1.md` |
| S2 (fast reps kept) | **pass** | recall 98.3 → **99.1 %**; fast rows: squat 100 / 96.6 (unchanged), arm raise 88.7 → 92.5 % (15 fps), 96.2 → 100 % (30 fps) |
| S3 (frame rates, patterns) | **pass, 8 of 8 cells** | false reps off → on. Alternating: 15 fps 29 → 0, 24 fps 6 → 1, 30 fps 1 → 0, 60 fps 4 → 0. One-sided: 33 → 0, 7 → 0, 2 → 0, 4 → 0. Side errors never higher (worst on: one-sided 24 fps 1.2 %, off 1.8 %); recall higher in every cell. `lsr-s3-*.md` |
| S4 (no false alarms) | **pass** | without swaps (six default disturbances, 15/30 fps): every scored number identical to off. `lsr-s4-*.md` |
| S5 (uncertain, not lost) | **pass** | 8 "can't see" pauses on the swap set (limit 12; closed guard: 62) |
| S6 (real recordings) | **pass, with 2 unverified side changes** | 65 clips: 28/36 exact and total error 24, same as off; 0 false reps on the 14 clips with no exercise. No count changes. Corrections on 11 clips (8 lunge clips, legs; 3 shoulder flexion clips, mostly marked unclear). **Two lunge reps change side** (dr-lunges-12 rep 1 left → right; dr-lunges-6 rep 1 right → left, both side-on, both held-out test clips). I looked at one frame of each and could not tell which leg is which from the side; **not verified**. Also lunge-6: 2 knee-past-toes cues no longer fire; shoulder-flexion-3: 4 → 3 elbow-bent cues. `S6-real-clip-corrections.txt` |
| S7 (cost) | **pass** | no added delay (decided on the frame); about 0.002 ms per frame on the laptop (limit 0.05) |
| S8 | **pass** | 6 unit tests (`limb-swap-restore.test.ts`); `pnpm check` passes |

## Evidence tiers and limits
- S1-S5, S7: SYNTHETIC. How often real phones swap labels is unknown.
- S6: RECORDED VIDEO, counts only. No clip has left/right truth, so side accuracy on real video is **not
  established**; the 2 changed lunge reps need a person who can tell the legs apart (or the owner's own recordings with a
  known leading leg).
- Not tested: legs on unilateral leg exercises in simulation (the generator moves only arms for side-specific work).

## Status
Passes its frozen rules on attempt 1. Stays **off**. Before test accounts: a phone check with `?camlr=1` (alternating
arm raises and lunges, leading leg noted). Before patients: that check, and the owner's approval.
