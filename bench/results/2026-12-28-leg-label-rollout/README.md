# Leg-label correction (display only): staged rollout check (28 Dec 2026)

Owner approval (28 Dec): staged rollout, provided it does not affect counting, ROM or clinical assessment; all
regression tests pass; it stays independently reversible by a switch; real-device visual verification confirms it.

## Conditions
| Condition | Status | Evidence |
|---|---|---|
| No effect on counting, ROM, assessment | **met (SOURCE + UNIT)** | `pose.ts` 440-457: the tracker receives `smoothed`, built from `checked`; the correction runs on a copy for the drawing only (`cleaned` → `display`). Its only other output, `drawnJoint`, moves the red fault highlights in the drawing (`ExerciseRun.tsx` 1015). `display-leg-identity.test.ts` 123-127 assert the measurement frame is never changed. |
| Regression tests pass | **met** | `pnpm check` passes (28 Dec). |
| Independently reversible | **met** | Switch `displayLegIdentity` (code LI); per device `?camlegs=0` / `?camlegs=1`; patients use the EXPERIMENTAL bundle where it is off. |
| Real-device visual verification | **partly met** | 24 Dec: replay of fresh phone files, drawn leg swaps in lunges 15 → 3, clean clips identical (RECORDED, phone landmarks). A live visual check by a person on the phone has not been done. |

## Stages
1. **Test accounts (in place since 24 Dec):** on by default (`TEST_ACCOUNT_DEFAULTS`).
2. **Owner's live phone check (next):** with a test account, lunges and a side-on squat, `?camlegs=1` then `?camlegs=0`;
   confirm the legs are drawn on the correct side more often with it on and nothing else changes.
3. **Patients (only after stage 2 and the owner's approval):** one-line change, `displayLegIdentity: true` in the
   EXPERIMENTAL bundle, with the camera-switches test updated; reversible by reverting that commit or per device with
   `?camlegs=0`.

No code changed for this step.
