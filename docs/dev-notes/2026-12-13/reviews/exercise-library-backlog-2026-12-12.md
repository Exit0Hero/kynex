# Exercise library: risk backlog (owner decision of 12 Dec 2026)

**Status of this backlog**
- **Source:** the read-only audit `exercise-library-audit-2026-12-12.md`, base 7963c00. The owner accepted it as a
  source-code risk assessment, NOT as a validated failure-rate assessment.
- **No fix is proposed or implemented here.**
- **Protected:** the original engine, the other 24 exercises, Phase 7, the rejected candidates and the historical
  benchmarks are all unchanged.

**Targeted verification (step 1 below)**
- The owner asked for these three concerns to be verified with tests before any fix is proposed.
- Script: `D:/dev/reviews/verification/verify-shared-risks.ts`, outside Git.
- It runs against the unchanged engine source in the calf-b worktree; its source tree is identical to 7963c00.
- Label: SIMULATED, using the project's own synthetic generators (`test/synthetic.ts`, `test/side-synthetic.ts`).
- It shows whether a mechanism can be reached. It does not show how often it happens with real people.

## 1. Verified items (12 Dec 2026)

### V1. Squat: learning the resting level during a rep (audit E-8, E-9)

Setup: front view; a straight standing knee reads 150 deg, as in the existing squat-rest.test.ts.

| Case | Result | Verdict |
|---|---|---|
| Control: 6 squats to 80 deg | 6 full | baseline |
| Held part-squat at 140 deg for 2 s at set-up, then 6 squats | 6 full | E-8 trigger **not reproduced** in this case |
| Held part-squat at 135 deg for 2 s at set-up | 6 full | **not reproduced** |
| A 1.2 s pause at 140 deg on the way up, 5 squats | 5 full | **not reproduced** |
| Stuttering ascent (140 -> 124 deg -> standing), 5 squats | 5 full **plus 2 extra partial records** (peaks 125 and 124 deg); one rep's end moved later (11.7-13.8 s) | E-9 **reproduced**: one squat can produce an extra partial record |

Concern status:
- **E-9 fragmentation:** confirmed in simulation.
- **E-8 learning the resting level from a set-up hold or a hesitation:** not reproduced in the cases tried. The audit's
  trigger, a steady window whose top is within exit + restAdapt/span, may need other depths or timings. It stays open
  and is not confirmed.

### V2. Glute bridge: resting reading (audit E-26 W1, SM-8)

Setup: side view, lying on the back; definition rest 125, target 165, hold 1500 ms.

| Case | Result |
|---|---|
| Lying flat on the synthetic figure | progress 0.05, inside the rest zone |
| 5 bridges (hips 18 cm), returning flat | 5 full |
| 5 bridges, hips resting **3 cm** off the floor between reps | **0 records, no event** |
| 5 bridges, hips resting **6 cm** off the floor between reps | **0 records, no event** |

Concern status:
- **Confirmed in simulation:** if a person's resting reading sits at or above the return level (about 3 cm of hip lift
  on this figure), the machine never re-arms. Every bridge is then lost silently.
- **Still unverified:** whether real people rest there. The synthetic geometry is not a real body, and the audit
  could not determine it from the code. This needs a recording of real bridges with independent truth.

### V3. Range level moves the start and return levels (audit SM-11)

Setup: shoulder abduction, rest 30, target 150, 5 raises per case. Both arms are tracked, so each raise gives up to 2
records.

| Arm raised to | reduced (x0.6) | standard | advanced (x1.2) |
|---|---|---|---|
| 40-60 deg | nothing | nothing | nothing |
| 70-80 deg | 10 partial records | **nothing** | nothing |
| 100 deg | 10 full | 10 partial | nothing |
| 120 deg | 10 full | 10 partial | 10 partial |

Concern status: **confirmed in simulation.**
- The movement needed to *start* a rep scales with the range level. A 70 deg raise is recorded under "reduced" and
  silently ignored under "standard".
- This contradicts the code comment at tracker.ts:646-648 ("the start / return levels ... stay").
- Separately, the saved session records neither the range level nor the scaled target (sessions.ts:158-166). That half
  belongs to the prescription-integrity workstream, R1-R11, which is already frozen.

## 2. Backlog (shared mechanisms; not prioritised for fixing; each needs frozen criteria and owner approval first)

| ID | Mechanism | Exercises | Evidence | Next step (verification only) |
|---|---|---|---|---|
| BL-1 | A rep in progress is dropped without a record or event on a gap of 1 s or more, or at finish() (finish keeps only holds of 1 s or more) | all rep exercises | Code at tracker.ts:686, 1128-1189, 1816-1822 (I checked finish()). Calf: physical, 12 Dec | A synthetic gap and finish() test per exercise family |
| BL-2 | Single start reference, median of the first 1500 ms, tolerance 3 cm or 8 deg, never retaken | 8 personal-baseline exercises | Code at tracker.ts:544-548 (I checked) | A synthetic contaminated-start test, as calf B1-B4, per exercise |
| BL-3 | Range level scales the start and return levels; not saved | 23 rep exercises | **V3 confirmed (SIMULATED)** | Joins prescription R1-R11; owner decides the intended behaviour |
| BL-4 | Squat: a stuttering ascent adds a partial record | squat | **V1 confirmed (SIMULATED)**; E-8 not reproduced | Physical squat recordings with stutters; try other E-8 depths |
| BL-5 | A rest reading at or above the return level means the machine never re-arms (silent) | 17 fixed-rest exercises; **glute bridge V2 confirmed in simulation** | Simulated; resting reading of real bodies unknown | Real recordings per exercise, resting reading against the rest zone |
| BL-6 | Small or short movements leave no record (below partial or minRepMs) | all rep exercises | Audit SM-4 (code) | A decision on whether they should be reported, the same question as calf Decision 3 |
| BL-7 | A held top needs one unbroken run; a single noisy frame restarts the timer | 7 exercises with holdMs | Audit SM-10 (code) | Synthetic noisy-hold tests |
| BL-8 | Required landmarks the metric does not use (far-side or unused points) stop counting | forward bend, arm raises, chin tuck, bird dog, hip extension, marching, SLR, glute bridge | Audit SM-12 (code) | Replay of the 11 Dec runs, counting the stops caused by these points |
| BL-9 | The near side is re-decided on every frame and can flip mid-rep | 7 bilateral exercises | Audit SM-6 (code); calf fixture flip at about 96 s (RECORDED VIDEO) | Count the flips in the replay fixtures |

Order: the owner decides. The calf option B workstream comes first, as approved. Nothing here changes the 24 protected
exercises without its own criteria, QA and approval.

## DEFERRED — KYNEX ANATOMICAL SKELETON V2 (added 12 Dec 2026; do not implement)
Start only after all existing camera phases, improvements and physical verification are complete.
Visual style per the owner's reference video:
- thin colour-coded anatomical connections; small joint markers;
- connected torso and pelvic geometry; semi-transparent anatomical polygons;
- exercise-specific anatomical highlighting; optional dotted alignment reference lines;
- smooth, synchronized skeletal rendering;
- NO numerical scores or analytics dashboard from the reference video.
Must reuse the existing anatomical architecture and keep observed / derived / estimated / unreliable landmarks visually distinct.
No SAM models or new architectures.

## BL-10: VP8 test covers the view debounce only (added 12 Dec 2026, deferred)
`lib/motion-experimental/test/view-integrity.test.ts` VP8 ("rapid flicker") never produces a view event, because each
wrong period is under the 700 ms debounce; it tests the debounce, not flicker across actual wrong-view pauses. A test
with repeated short wrong-view pauses (700 ms-1 s) during reps is missing. Related documented limitation: an unseen
period under 1 s can hide part of a counted rep (docs/camera-evidence/2026-12-12_viewpoint-integrity-criteria.md).
No threshold or recovery change without physical evidence (camera development frozen until the physical retests).
