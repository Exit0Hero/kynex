# Pose-aware identity check: diagnosis and frozen criteria (25 Dec 2026)

Owner request (25 Dec 2026): keep the multi-person identity objective, find out why genuine patients trip the
sudden-size-change rule of the stricter re-acquisition (HR, off for every account), and try pose-aware validation.

## Diagnosis (RECORDED VIDEO, 101 clips + built two-person videos)

I logged all 17 first triggers of HR's size rule and looked at the frames before and after each one.

| Triggers | Cause | Verdict |
|---|---|---|
| 6 (every shoulder clip: about 1 000 of the 1 061 frames held back) | **Edit cuts in stock videos**: a wide shot jumps to a close-up of the same person | false trigger |
| 5 (calf, bicep, gym squat) | Same shot; the torso points used were off-screen or low-reliability guesses (legs-only framing, low angle) | false trigger |
| 5 (dr-squat-3) | The candidate really switched to the other person of a pair | correct |
| 1 (woman beside a poster) | unclear | inconclusive |

**Correction:** the impact note said raising the arms trips the rule. That is wrong. Arm movement was not the cause.

There are two design faults:
- it measures size from torso points that are not reliably seen;
- once triggered, it latches until the old picture size returns, which never happens after a zoom or a moved phone.

The model's world landmarks (metres) give a pose-aware body size. Torso length and shoulder width are:
- **stable across the edit cuts** (changes of 1–2.5 %);
- **only weakly different between two people** in the built videos (torso within about 3 %, shoulder width 8–13 %).

So world size can confirm "same build, camera changed", but cannot prove "different person".

## Candidate PI (switch `poseAwareIdentity`, off for every account; research only)

This is a new mechanism, not a third HR attempt. HR's latch, provisional lock and distractor changes are **not**
used. It starts from the patient behaviour (HR off) and adds one check:
1. **Reliable size only.** A size break is judged only when all four torso points are inside the picture (2 %
   margin) with visibility ≥ 0.8, in both the lock and the new frame.
2. **Size break** = the same test HR uses:
   - torso length and shoulder width both change in the same direction by at least 15 %;
   - after an interruption, a soft miss or a displacement of 0.6 body sizes;
   - within 250 ms.
3. **No latch.** On a size break the new body's world torso length and shoulder width are compared with the lock's:
   - **Within 8 % and 12 %:** the same build seen differently (camera moved or zoomed). The person is accepted and
     must show **readiness again** (the existing re-placement), because identity cannot be proven.
   - **Otherwise:** the frame is rejected as a shape discontinuity and the person goes through the normal
     re-acquisition, which also needs readiness. There is never a lock-out.

## Acceptance criteria (frozen before implementation), against the baseline (PI off = patient behaviour)

- **PI-1** Built two-person videos (4 sets): reps by a non-patient (`suspectReps`) ≤ baseline in every scenario, and
  wrong/unknown selected frames ≤ baseline in every scenario.
- **PI-2** Real clips: accepted share of frames with a person ≥ baseline − 0.5 points (baseline 77.2 %).
- **PI-3** Real clips: recovery after a ≥ 1 s loss, p95 ≤ baseline × 1.10 (baseline 2 333 ms).
- **PI-4** Hand-labelled reps: no clip worse; exact ≥ 29/36; total error ≤ 23; 0 false reps on the 13 negatives.
- **PI-5** Visual check of every changed episode on real clips: no new acceptance of a poster or other person.
- **PI-6** Off reproduces the baseline exactly (frame-by-frame replay, 0 differences).
- **PI-7** At least one measurable identity gain: PI-1 strictly lower somewhere, or a real-clip episode where a
  different person is newly made to re-confirm readiness.

At most two attempts. If both fail, PI stays off and this file records why.
