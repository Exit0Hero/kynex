# Patient continuity audit, 25 December 2026

## Frozen before changing selection, base ed8f3f9

This checks the default two-person path. No further single-person scheduling,
sentinel, smoothing, confidence or brief-resume trials. At most two attempts
at a new selector change. Keep the 13 December RQ and BG tests unchanged.

1. Rebuild all eight composite scenarios from repository videos at 15 Hz,
   180 frames with entry at 60 and source offset 2 s. Development uses squat
   with shoulder abduction. Reserve forward lunge with calf raise for one
   evaluation after code freeze. Neither pair constitutes clinical validation.
2. Remove the patient completely on explicit absence frames. Separate unknown
   source labels, covered torso centres and unambiguous absences. Report nearest
   torso as a proxy. A bystander cannot earn patient availability. Report full
   rep intervals touching suspect selections and faults on those frames.
3. Fix broken continuity invariants first. Require fresh, consecutive evidence
   for a new lock. Rejected candidates must never relocate the patient's lock.
   Preserve isolated-miss behaviour, readiness and refusal around ambiguity.
   Require regressions that fail before the fix. No extra wrong selections
   or suspect counts in any scenario. Require unchanged clean solo selections,
   counts and coaching, and identical 288 engine replays. Report loss of
   availability separately. Any confirmed substitute receiving measurements
   blocks production even if the selector is improved.
4. Keep display and clinical paths separate. For allocation or scheduling
   changes require identical clinical output and no weakening of identity
   checks. Reject any model, threshold or account changes without prior
   evidence and approvals. Phone gates remain those already recorded.

## Selection design frozen after reproduction, before implementation

The first development substitution gave 116 selected frames with the patient
absent. At frame 62 projected torso and shoulder span rose together by over 15%
in 200 ms at nearly fixed centre. World estimates stayed similar. During
overlap a single candidate jumped sideways more than 0.6 torso lengths with
the same scale change. These are development observations.

* Keep accepted position separate from tentative recovery. Discard tentative
  evidence on misses, including a frame with only a known distractor. Require
  every quick recovery point to match the accepted position and its immediate
  predecessor. Preserve full reacquisition elsewhere.
* Attempt 1 for projection discontinuities uses existing bounds. After a
  stable lock, in at most SHORT_GAP_MS, both torso length and shoulder span
  must change together by at least 15% in the same direction, with a loss
  or centre jump of at least OVERLAP torso lengths. Reject this change and
  keep the pre-interruption reference until matching evidence returns.
  Inconclusive poses cannot clear a suspected substitution. Require readiness
  on return. No image storage, appearance fingerprint or extra model.
* A single span changing with a turn, a normal approach over several frames
  and an ordinary short occlusion must still work. Require zero selected
  frames during the masked development substitution and unchanged solo
  delivery. Report ambiguity and limits even when the development case passes.

Attempt 1 blocked all 116 absent-person deliveries and all 120 covered-centre
deliveries in overlap. A larger entrant still reached the new-lock path at
frame 75 because its first jump exceeded the spatial gate. All 105 subsequent
selections were unscored by the covered-centre metric. Inspection of centre
coordinates showed selection moved from 0.40 to the newcomer's 0.72.

Attempt 2, frozen before changing that path, applies the same check before
routing to the full new-lock path. Require no delivery on that abrupt
replacement, retain RQ1–5 deliberate repositioning and the same other gates.

## Decision after freezing attempt 2

Compare ed8f3f9 and the guarded selector on the same cached two-pose outputs.
These are deterministic composite replays of demo videos with MediaPipe Full
on a cloud CPU, not multi-person patient recordings. Rounding is to whole
percent. Entries show incorrect selections before → after, followed by
patient availability on scorable frames (unchanged). All eight scenarios
ran on both pairs, 180 frames each. No parameter changes after opening
the reserve.

| Scenario | Development | Reserved |
| --- | --- | --- |
| Alone | 0 → 0, 100% | 0 → 0, 100% |
| Background | 0 → 0, 100% | 0 → 0, 100% |
| Crossing | 0 → 0, 99% | 12 → 12, 52% |
| Disappear and return | 0 → 0, 99% | 0 → 0, 99% |
| Larger entrant | 0 → 0, 100% | 0 → 0, 98% |
| Overlap | 0 → 0, 100% | 27 → 27, 81% |
| Reflection | 83 → 83, 46% | 0 → 0, 99% |
| Substitution | 116 → 0, 100% | 116 → 116, 100% |

Availability in substitution describes only the visible segment before the
patient disappears. The counts of *selected* frames of unknown identity
in development were 105 → 0 (larger), 120 → 0 (overlap), 3 → 3 (crossing).
The reserve had 10 → 10 in crossing. All other unknown counts were zero.
Only explicit absences prove that the selected pose cannot be the patient.
The other errors use proximity to an estimated source centre, not manual
labels or proof of anatomical identity.

Full reps remained 0 in development and 6 in reserve in both versions.
No completed full-rep interval touched a flagged selection and no fault
was emitted on one. Those small totals cannot establish safety. The
substitute still reached the reserved replay's downstream tracker. The
guard helps when scale breaks abruptly and measurably. It cannot identify
a person across ambiguous geometry or a mirror. It can also keep withholding
a patient who changes distance abruptly until the original scale returns.
The clinical release gate **fails**. Keep the PR in draft. Do not change
the rejection thresholds or use this reserve to tune another attempt.

## Moved behind a test-account switch (25 Dec 2026, owner decision)

The stricter re-acquisition from 72837eb failed its own release gate above, yet it applied to every account. On the
owner's instruction it is now behind the switch `hardenedReacquisition` ("HR"): on for test accounts, off for
patients. Off reproduces the previous behaviour exactly:
- Replay: the guard from ed8f3f9 against the switched-off guard, on every recorded two-person frame of the 101 clips,
  at confidence 0.5 and at detection 0.5 / presence 0.3 / tracking 0.3, in both normal and research modes.
  **0 differences in 140 212 frames**, comparing the selected person, reason, readiness, decision and diagnostics.
- Switched on, the selection differs on 2 606 frames (normal mode).
- The three tests written for the new behaviour now build the guard with the switch on. Every older test passes
  with it off.
