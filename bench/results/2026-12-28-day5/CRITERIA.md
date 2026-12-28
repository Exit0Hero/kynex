# Day 5: patient identity and tracking safety, frozen criteria (28 Dec 2026, before any run)

Directive items: reproduce wrong-person scenarios; identity continuity; safe interruption and reacquisition;
occlusion; left/right limb consistency; review of the disabled leg-identity candidate; long-session recovery.

**Already closed, not re-opened today (two-attempt rule):**
- the identity lock (IL attempts 1 and 2, 25 Dec, `docs/camera-evidence/2026-12-25_identity-p0-investigation.md`);
- the limb-swap guard (attempts 1 and 2, 9 Dec, `bench/results/2026-12-09-limb-swap/README.md`, switch off).

The only identity design not yet tried uses the person detector as an identity sensor. It needs the owner's approval,
and its COCO licence is unresolved ("no model with unresolved production licensing may be deployed"). So A and B below
are measurements, not fix targets. No facial recognition and no stored biometric profile are used or proposed.

## A. Wrong person (RECORDED VIDEO: real MediaPipe on composited two-person clips, truth known by construction)
Command: `node bench/camera/adaptive-replay.ts <set> squat -4,0` on the 25 Dec composite sets (`data/identity-2026-12-25/*`,
`data/hybrid-2026-12-25/{A,B}-ke60`). V = -4 is the patient setting (one-person model with the guard).
- **A1 (reproducibility):** every V = -4 row is identical to `bench/results/2026-12-25-jitter/one-person-identity.txt`.
  Any difference must be traced to a named commit.
- **A2 (report):** wrong frames reaching measurement and reps involving the wrong person, per scenario.

## B. Left/right limb consistency (SYNTHETIC, `run-synthetic.ts --perturb swaps`)
Settings as on 9 Dec: squat and shoulder abduction, slow/normal/fast, 15 and 30 fps, seeds 101-108 (96 sequences).
Marks are the 9 Dec "experimental, guard off" row: false reps <= 13, side errors <= 1.9 %, recall >= 93.2 %.
- **B1 (regression, like for like, `--filter experimental`):** meets all three marks.
- **B2 (patient setting, `--filter experimental-refined`):** meets all three marks. A failure is documented, not fixed
  (the guard is closed).

## C. Occlusion (SYNTHETIC, new `bench/camera/occlusion-sweep.ts`)
Every rep-counted exercise in `view-sensitivity.ts` MOVES, at its intended view, 6 reps. In every rep, the joints the
exercise needs (both sides) are hidden for D = 200, 500, 1000 or 2000 ms, centred on the lift, the top or the return.
Hidden means visibility 0.3 and the coordinates drifting sideways by up to 0.04 (picture) / 0.1 m (world), as the
existing generator does. A clean run (nothing hidden) is the control.
- **C1:** no sequence counts more full reps than the 6 performed.
- **C2:** no counted rep reports a depth (progress) more than 0.10 above the largest depth in the clean run of the
  same exercise. Hidden, drifting coordinates must never make a movement look bigger.
- **C3 (report):** reps counted per duration and phase.

## D. Long session (SYNTHETIC, new `bench/camera/long-session.ts`)
30 minutes at 30 fps: sets of 10 reps, each set followed by 60 s of standing still, with a 2 s loss of the person
(no body returned, then a re-acquired frame) in the middle of every rest. Squat, and side bend (which needs a standing
reference, so it re-captures after each loss).
- **D1:** full reps counted = reps performed, exactly.
- **D2:** mean time per frame in the last 5 minutes <= 1.5 x the first 5 minutes (laptop wall clock).
- **D3:** heap after a forced garbage collection at the end <= heap at 5 minutes + 25 MB.

## E and F (SOURCE reviews, report only)
- **E:** the disabled leg-identity candidate: what it does, its evidence, what is needed to decide.
- **F:** what stops, and what restarts, on an interruption and a re-acquisition today.

## Fixes
Only C1, C2, D1, D2 and D3 are fix targets. At most two attempts each, each attempt's criteria pushed before code,
every fix behind an off switch. No limit changes.
