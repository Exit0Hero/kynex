# Day 5 report: patient identity and tracking safety (28 Dec 2026)

Criteria frozen and pushed before any run: `CRITERIA.md` (7b7412c). No engine code changed today; no switch changed.

## Results by directive item

| Item | Result | Evidence |
|---|---|---|
| Reproduce wrong-person tracking | **A1 pass** (re-run identical to 26 Dec). In the patient setting, 196 wrong-person frames reach measurement in the composite clips outside same-spot swaps, and 0 reps involve the other person there; 1 rep does in a same-spot swap. | RECORDED VIDEO (real MediaPipe on pasted two-person clips; truth by construction; not real two-person footage). `A-wrong-person.txt` |
| Identity continuity | No change possible today: the identity lock closed after 2 attempts (25 Dec). The one untried design (person detector as identity sensor) needs the owner's approval and a licence decision. | SOURCE, `docs/camera-evidence/2026-12-25_identity-p0-investigation.md` |
| Safe interruption and re-acquisition | Reviewed (F below). Long sessions with a loss in every rest count every rep. Day 3's reference fix (`?camrr=1`) is still off pending a phone check. | SOURCE + SYNTHETIC |
| Occlusion | **C1, C2 pass** (144 cases, 6 exercises). A hidden, drifting limb never added a rep or made a movement look deeper. When the top of a rep is hidden for 1 s or more, the rep is not counted (the safe direction). | SYNTHETIC, `C-occlusion.txt` |
| Left/right limb consistency | **B1, B2 FAIL.** With brief left/right label swaps: 30 false reps in 96 sequences (mark 13), side errors 5.1 % (mark 1.9 %). Recall improved (98.3 % against 93.2 %). All false reps are on the alternating arm raise, mostly at 15 fps. Bisection: caused by d0263e5 (21 Dec fast-reps change). Not fixed: the limb-swap guard is closed; logged as H13. | SYNTHETIC, `B-swaps-*.md` |
| Disabled leg-identity candidate | Reviewed (E below). Display only; passed its gate on 24 Dec; on for test accounts, off for patients; awaiting the owner's decision. | SOURCE + earlier PHYSICAL |
| Long-session recovery | **D1, D2, D3 pass.** 30 min, squat and side bend, 200 of 200 reps each, 19 losses with re-acquisition; time per frame does not grow (0.02 → 0.01 ms); heap 9.9 → 10.3 MB. | SYNTHETIC, `D-long-session.txt` |

## A. Wrong person, per scenario (V = -4, patient setting)
Wrong frames reaching measurement: slow walk in front 29-33 per clip (about 2 s), someone close beside 19-37, fast
crossing 6-16, same-spot swap 105. Alone, background person, mirror, disappearing: 0. The two-person camera (V = 0,
no longer used for patients) avoids the slow-walk frames but is worse with someone close beside (up to 73 frames and 3
wrong reps). **Safety register H1 corrected from "controlled" to "open".**

## B. Why the left/right result got worse
The 9 Dec figure (13 false reps) still reproduces on the 9 Dec code (ab30fa6). Bisecting 109 engine commits gives
d0263e5 as the first with 30. That change confirms a return to rest from the next frame and judges minimum rep time on
the whole movement, so brisk squats count (recall up). The side effect: when the model briefly labels the raised arm
as the other arm, the alternating arm raise can close a rep on the other side. How often real phones swap labels is
unknown (none seen on front-view arm raises so far). Options for the owner, none started: (1) accept, pending real
data; (2) a new design limited to alternating exercises, with fresh criteria; (3) re-test the closed guard on today's
engine (would be a third attempt).

## C. Occlusion, reps counted (of 12 per cell: 6 reps x 2 drift directions)
Hiding for 200 or 500 ms changes nothing anywhere. 1000 ms over the top loses the rep for arm raise, side bend, back
extension and squat; 2000 ms loses most reps except those hidden only on the lift or return. Not judged (no control
reps from the simulator): forward bend, forward lunge, calf raise.

## E. Leg identity (display only)
`artifacts/web/src/lib/display-leg-identity.ts` swaps leg labels **only in the drawing**, only on evidence of a model
label jump, vetoed by hip position, never held over 2 s, and never reaches counting, measurement, coaching or reports.
24 Dec gate on fresh phone files: drawn swaps in lunges 15 → 3, clean clips identical. Status: on for test accounts
(`TEST_ACCOUNT_DEFAULTS`), off for patients, awaiting the owner's decision. It does not address H13 (counting).

## F. Interruption and re-acquisition today (SOURCE)
- **Brief miss:** the tracker keeps the rep but treats the missing frames as breaking timing evidence (`tracker.ts` `miss`).
- **Gap of 1 s or more, or a re-acquired person:** the rep under way is dropped; recorded reps and holds are kept;
  holds break (`tracker.ts` 1021-1033).
- **Re-acquired person:** counting pauses until the person re-places in the start position (`REPLACE_IN_MS` 500 ms);
  the standing reference is re-captured (1.5 s still); the guard also requires readiness (`subject-continuity.ts`).
- **Identity is never established by re-acquisition:** a different person who re-places at the same spot is accepted
  (composite swap scenario). This is the open part of H1.

## Checks
- `pnpm check` passes: lib/motion 41/41; motion-experimental 1,271 + 1 skipped; web 657 + 12 skipped; api 230/230.
- Bench typecheck passes; new bench tests `occlusion-sweep.test.ts` and `long-session.test.ts` pass (bench tests are
  not part of `pnpm check`).

## Not done today
- Real two-person recordings (protocol ready: `docs/TWO-PERSON-RECORDING-PROTOCOL-2026-12-25.md`). Every identity
  number above is from pasted composites or simulation.
- Camera-motion detection from the phone's motion sensor (Day 1 plan): not started; H8 stays open.

## WhatsApp summary
> Day 5 (identity and tracking safety): Re-ran the two-person test clips. In today's patient setting, about 2 s of
> another person's movement still gets measured when someone walks slowly in front or stands close beside, though
> only a same-spot swap ever counted a rep for the wrong person. I've corrected our safety list from "controlled" to
> "open". The fix that's left needs your approval (and a licence check). Blocked limbs never invent reps or exaggerate
> movement. A 30-minute session with repeated losses counted every rep and didn't slow down. One new problem found:
> if the model briefly mixes up left and right arms, the arm raise can count extra reps. It traces back to the 21 Dec
> fast-reps change; no fix started. Tomorrow: devices and environment.
