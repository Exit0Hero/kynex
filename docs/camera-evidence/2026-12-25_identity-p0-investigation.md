# P0: suspected wrong-person tracking (opened 25 Dec 2026)

**Owner instruction:** treat the suspected wrong-person tracking as P0; identity integrity comes before FPS. Do not
describe it as a confirmed production defect until the evidence establishes it.

**Status:**
- **Mechanism shown** in code (SOURCE) and in composited clips (RECORDED VIDEO, synthetic composites).
- **Not established on real two-person footage.** The phone signal (PHYSICAL) is consistent with it but unconfirmed.
- **Not a confirmed production defect.**

## 1. Evidence preserved

- **Phone session (PHYSICAL), raw summaries outside the repository** in `C:\Users\kanch\kynex-lab\data\phone-session`
  (11 files). SHA-256 of the final file (rounds 3 + heat): `b470d9d1…6d6bd99`. The repository summary is
  `bench/results/2026-12-25-phone-session/README.md`.
- **The signal:**
  - in round 3, while the helper walked, today's camera reported a body more than a torso length from the owner's
    spot in 44 frames, and the hybrid in 160;
  - the owner confirms the helper walked and the owner stayed on the mark;
  - no frames exist, by design, so this cannot be checked frame by frame.
- **Reproducible baseline:** composited clips and the replay below. Commands:
  - `node bench/camera/adaptive-replay.ts <dir> squat -3,0,-2`, where V = −3 is the upstream camera, 0 the current
    camera and −2 the hybrid;
  - output: `bench/results/2026-12-25-identity-p0/`.

## 2. How another person can inherit the patient's tracking (SOURCE)

**The guard** (`artifacts/web/src/lib/subject-continuity.ts`, used by every account) is **spatial continuity only**.
Its own header says it "does not recognise who anyone is".

1. **One body, close enough, is accepted as the patient.**
   - When the model returns a single body, `selectContinuous` accepts it if `continuity()` passes: centre within 0.95
     torso lengths of the last position, and size between 0.45× and 2.2× (lines 226–233).
   - Then it **moves the remembered position to that body** (line 408: `this.anchor = next`).
   - Nothing in this path compares body build. The size profile is checked only after a loss (`recovering`,
     `tryReacquire`, `resumed-after-miss`).
2. **The model itself switches bodies.** In two-person mode MediaPipe often returns **one** body when two people are
   close or one occludes the other.
   - On the phone it reported a second person in at most 17 frames of any helper stretch, while the NanoDet detector
     saw two or more far more often.
   - On composites it returned a single body that alternated between patient and newcomer frame by frame (trace,
     B overlap: frames 82–129).
   - So the guard is fed one body whose identity silently changes.
3. **Dragging.** Because the position moves with each accepted frame, a person who takes over for one frame can pull
   the lock away as they walk on. Slow crossing, frames 140–176: "recovered", then "continuous: other", then
   "kept-continuous: other" with two people in view.
4. **Recovery can land on the other person.**
   - "Recovered" needs three continuous frames and a plausible size (0.75–1.33× by world shoulder and torso). That is
     a gross check, which another adult usually passes.
   - Traces show `recovered:other` and `resumed-after-miss:other`.
5. **Swaps at the same spot** (the patient leaves, someone else steps in) defeat every rule, as the header already
   says.

**Original upstream camera for patients:** one-person model and **no guard at all**. Whatever MediaPipe tracks is
measured (`upstream/main` 7c42779, `pose.ts`: `numPoses = experimental ? 2 : 1`, `subject = experimental ? … : null`).

## 3. Do reps, angles and feedback continue during a switch? (SOURCE + RECORDED VIDEO)

- **SOURCE:** every frame the guard delivers goes through PoseIntegrity, then the smoother, then readiness, and on to
  `onFrame` and the tracker (`pose.ts` 372–455). No identity confidence travels with it. The only pause is readiness
  after a re-acquisition or a recovery from a gap of 1 s or more (`needsReadiness`). A switch inside continuous
  tracking pauses nothing.
- **RECORDED VIDEO (composites):**
  - **every** wrong-person frame reached measurement (`wrongMeasd` = `wrong` in every row);
  - in the same-exercise overlap, **all 3 counted reps included wrong-person frames**;
  - in B substitution, 1 rep did, in all three cameras;
  - no form-fault feedback fired on a wrong frame in these clips (`wrongFaults` 0). Feedback follows the same path, so
    it would fire if the other person's form triggered it.

## 4. Same clips, three cameras (RECORDED VIDEO; real MediaPipe on composited frames)

Truth is known by construction: where each person was placed. Wrong = a delivered body nearer someone other than the
patient, or a body delivered while the patient was hidden.

| Clip | Wrong frames: upstream / current / hybrid | Reps involving the wrong person |
|---|---|---|
| A crossing (fast, in front) | 6 / 0 / 0 | 0 |
| B crossing | 16 / 0 / 0 | 0 |
| **Slow walk in front (new)** | **29 / 29 / 29** (about 2 s) | 0 |
| Slow walk in front, same size (new) | 33 / 0 / 0 | 0 |
| Same exercise, slow walk (new) | 29 / 0 / 0 | 0 |
| A larger person beside | 34 / 19 / 19 | 0 |
| A same-size person close beside | 27 / 51 / 51 | 0 |
| B same-size person close beside | 47 / 76 / 76 | 0 |
| **Same exercise, close beside (new)** | **0 / 73 / 73** | **0 / 3 / 3** |
| A swap at the same spot | 109 / 105 / 105 | 0 |
| B swap at the same spot | 107 / 103 / 103 | 1 / 1 / 1 |

**Reading:**
- **The current camera is not uniformly better than upstream.**
  - It is better for fast crossings and for a larger person nearby.
  - It is equal for a slow walk in front.
  - It is **worse for someone close beside**, because "kept-continuous" and "recovered" confidently accept a body
    the model has swapped.
- **The hybrid shares the current camera's identity behaviour** (same guard).
- **The slow walk in front gives about 2 s of wrong-person frames,** similar in kind to the phone's 3 s (today's
  camera) and 8 s (hybrid). That is consistent with the phone signal, but composites paste a rectangular patch, so
  the real-footage size of the effect is unknown.

Raw rows: `bench/results/2026-12-25-identity-p0/composites-three-cameras.txt`. Traces:
`current-camera-traces.txt`. New composites: `adaptive-composite.mjs` scenarios `crossing-slow` and
`crossing-slow-same`, patient dr-squat-4, newcomer dr-shoulder-abduction-2 or dr-squat-8, KE 40, K 180.

## 5. Reacquisition after partial and complete occlusion (SOURCE, design input)

- **Partial occlusion:** the model may keep tracking the patient or switch to the occluder. Today, any single body
  inside the gate is accepted.
- **Complete occlusion:**
  - with nothing returned, the lock is interrupted after two misses;
  - recovery needs three continuous frames plus the gross size check, then readiness;
  - with the occluder as the only body, it can be "recovered" onto the occluder if it sits within the gate.
- **The rule needed:** after any occlusion or close approach, the returning body must **not** be accepted because it
  is nearest or most visible. It must match the patient's **build** (as measured while alone), be the **only** person
  near, and show readiness before counting resumes.

## 6. Frozen acceptance criteria for an identity lock (IL), before any implementation

Frozen 25 Dec 2026. Switch `identityLock`, off for every account. At most two attempts. The owner's new recordings
are held out: never used to tune.

**Design, attempt 1:**
- **States.** The guard keeps a lock state, CONFIRMED or HOLD. In HOLD the frame still draws, but goes to the tracker
  as a miss: no reps, no angles, no feedback. No new screen element in attempt 1; any patient-facing prompt is a
  later layout decision needing mockups (D-055).
- **Enter HOLD on any of these:**
  - **T1 Someone near:** two candidates within 1.5 torso lengths of each other, or (if the person detector is
    running) a second box with score ≥ 0.30 that intersects the patient's region enlarged by 25 %.
  - **T2 Occlusion:** within the last 1 s, the candidate count fell from two to one while the two were within 1.5
    torso lengths.
  - **T3 Size step:** picture torso length and shoulder width both change by ≥ 15 % in the same direction within
    200 ms, with the centre moving ≥ 0.3 torso lengths (the PI size-break test, applied to every frame).
  - **T4 Build drift:** the median world torso length or shoulder width over the last 0.5 s leaves ± 10 % / ± 15 %
    of the patient's build profile. The profile is learnt only while CONFIRMED with one person in view.
- **Leave HOLD only when, continuously for 1.5 s:**
  - exactly one candidate in view, and at most one detector box near the patient (if the detector runs);
  - build within ± 8 % / ± 12 % of the profile (PI constants);
  - then the existing readiness confirmation before counting.
  - Proximity or visibility alone never releases a HOLD.
- **Detector use.** Using NanoDet as an identity sensor is a **separate question from the closed hybrid speed
  design**. The detector is COCO-trained (licence caveat in `2026-12-25_rtmpose-licence-and-technical.md`), so IL
  must pass with T1 computed **without** the detector. The detector-assisted result is reported separately.

**Criteria:**

| ID | Criterion | Mark |
|---|---|---|
| IL-1 | Unit tests | each trigger, each release condition, and "nearest body is not accepted" |
| IL-2 | Safety, composites (all sets above) | wrong-person frames reaching measurement ≤ 10 % of the current camera's total, swaps excluded (current: 248, so ≤ 24); **0 reps** involving the wrong person outside swaps; swaps no worse than current |
| IL-3 | No unnecessary rejection (instruction 9), the 101 single-person real recordings | 29 / 36 and 16 / 18 benchmark results unchanged, total count error not higher; rep count identical to current on ≥ 97 % of clips; measured-frame share down ≤ 2 points median and ≤ 10 points on any clip; composites alone / background / reflection: reps equal, availability ≥ current − 2 |
| IL-4 | Recovery | after a crossing, measurement resumes within 3 s of the other person leaving (median over crossing clips); 0 wrong frames after any release |
| IL-5 | Held-out validation, owner's recordings (protocol below) | wrong frames reaching measurement ≤ 10 % of current; 0 wrong-person reps outside swaps; patient-alone clips counted the same as current |
| IL-6 | Phone | phone session with per-stretch counts: off-patient frames during helper stretches ≤ 10 % of current's, squats not lower |

A pass on IL-1 to IL-4 allows the owner's recordings (IL-5) to be run. Nothing reaches patients without IL-5, IL-6
and the owner's approval.

## 7. Next

- Targeted recordings: `docs/IDENTITY-P0-RECORDING-PROTOCOL.md`.
- IL attempt 1 implementation, behind the off switch, only after this document is pushed.

## 8. IL attempt 1 result (25 Dec 2026): FAILS IL-3. Off and unwired.

Implemented exactly as frozen in `subject-continuity.ts` (option `identityLock`, default off). It is **not wired into
the app**: no switch, no account uses it. With the option off, behaviour is byte-identical: the labelled benchmark
gives 29 / 36 and error 23 with and without the code. Raw rows: `bench/results/2026-12-25-identity-p0/il-attempt1-composites.txt`.

| Criterion | Result |
|---|---|
| IL-1 unit tests | pass (off: never holds; on: near → hold, occlusion → hold, 1.5 s alone → release with readiness) |
| IL-2 safety, composites | **pass:** wrong frames reaching measurement outside swaps 248 → **1**; reps involving the wrong person outside swaps 3 → **0**. Swaps: A 105 → 0, B 103 → 67 (1 rep, as current) |
| IL-3 no unnecessary rejection | **FAIL:** labelled real clips 29 / 36 → **22 / 36**, error 23 → **45**; same count on 77 / 87 clips (**88.5 %**, mark 97 %); composite alone A 2 → 0 reps, reflection B 4 → 1 |
| IL-4, IL-5, IL-6 | not run (IL-3 failed) |

**Why (holds by trigger, composites):**
- **T4 build drift fired on patients who were alone.** In A, every scenario including "alone" (104 frames held):
  the model's world torso estimate changes by more than 10 % within a squat.
- **The release band (± 8 % / ± 12 %) then kept the hold for most of the clip.** The labelled clips that lost all
  reps (squat-4, squat-11, shoulder-flexion-4 and -5, shoulder-abduction-3) are single-person clips.
- **T2 occlusion fired on a mirror image** (B reflection: 97 frames).
- **T1 held dr-squat-3** (two people squatting side by side, correctly counted today) for the whole clip.

**Note on the baseline used for IL-3:** the 29 / 36 benchmark is computed on `data/poses-conf-0.5` (landmarks at the
app's confidence settings). The `poses-gpu-full` cache gives 28 / 36 (dr-squat-3 at 5). That is a difference in input,
not a regression: checked with the guard and tracker from four earlier commits.

### Before attempt 2 (the last allowed): a decision for the owner

- **Attempt 2 as currently proposed (not yet frozen):**
  - remove T4 as a trigger;
  - release on 1.5 s of one person whose build passes the existing gross check (0.75–1.33×) instead of ± 8 % / ± 12 %;
  - keep T1, T2 and T3.
- **Two known conflicts with IL-3 as written:**
  1. **dr-squat-3:** a person squatting close beside the patient is exactly the case where the composites counted
     the other person's reps. Any lock that pauses when someone is close will refuse to count dr-squat-3, which today
     counts correctly. IL-3 demands 29 / 36 unchanged, so attempt 2 would fail on this clip by design.
  2. **A mirror beside the patient** pauses counting (T2).
- **The owner is asked whether a pause while another person is within 1.5 torso lengths counts as a correct safety
  refusal**, as in the protocol benchmark, rather than an error. The criteria are not changed without that answer.

## 9. Owner decision and IL attempt 2 (frozen 25 Dec 2026, before building)

**The question put to the owner:** should a pause while someone is close beside the patient count as a correct safety
refusal? **Owner's answer (25 Dec 2026): "Yes, count as correct".**

**Amendment to IL-3 (owner-approved; only this changes):**
- On a labelled clip that the protocol benchmark lists as having a second person (`dr-squat-2`, `dr-squat-3`), a
  lower count is a **correct safety refusal** when the lost reps fall in frames held by T1 or T2 (someone within
  1.5 torso lengths, or two people becoming one). This is shown by the evaluator's hold log.
- Those clips are then scored as handled, like the protocol benchmark's refusals. They are left out of the 97 %
  same-count denominator.
- **Everything else in IL-3 stands:**
  - every single-person clip must count as today;
  - a mirror is not "someone close beside": composite reflection must keep its reps and availability ≥ current − 2.

**Attempt 2 design (the last allowed attempt):**
- **T4 build drift is removed as a trigger.**
- **Release:** 1.5 s of exactly one person whose 0.5 s median build passes the existing gross check against the
  patient's alone profile (0.75–1.33×, the re-acquisition range), then readiness.
- **T1, T2, T3, the hold behaviour and every constant other than these two are unchanged.**
- **Same criteria IL-1 to IL-6** (IL-3 as amended), same clips. If attempt 2 fails, IL closes, and the next step needs
  the owner's approval.

## 10. IL attempt 2 result (25 Dec 2026): FAILS IL-2 and IL-3. The identity lock closes. Off and unwired.

Raw rows: `bench/results/2026-12-25-identity-p0/il-attempt2-composites.txt`. With the option off, behaviour is
unchanged (29 / 36, error 23).

| Criterion | Result |
|---|---|
| IL-1 | pass |
| IL-2 safety | **FAIL:** wrong frames reaching measurement outside swaps 248 → **155** (mark ≤ 24). Same-exercise neighbour: 73 wrong frames and **3 of 3 reps involving the other person**, as without the lock. |
| IL-3 (as amended) | **FAIL:** labelled 29 / 36 → **28 / 36** (dr-shoulder-flexion-4: 4 → 1), error 23 → 26; single-person clips with the same count **95.3 %** (81 / 85, mark 97 %); composite reflection B 4 → 1 rep. dr-squat-2 and dr-squat-3 count as today (2 and 6), so the amendment was not needed for them. |

**What the two attempts show:**
1. **MediaPipe gives no reliable signal that someone else is close.**
   - When the neighbour does the same exercise beside the patient, MediaPipe returns **one** body that silently
     alternates, so T1 and T2 never fire. Only attempt 1's build check caught it, and that check also fired on
     patients alone.
   - On single-person clips MediaPipe sometimes reports a partial "ghost" second body overlapping the patient
     (T2 held 216 frames on dr-shoulder-abduction-3, a single-person clip).
   - **So "someone near", judged from MediaPipe alone, is both blind and noisy.**
2. **The model's own body-build estimate changes by more than 10 % within a squat,** so build cannot tell two
   adults apart frame by frame.
3. **An independent person detector saw the second person far more reliably:** on the phone (48–169 frames per
   helper stretch against at most 17 for MediaPipe) and on dr-squat-3 (2 people in 96 of 96 frames, MediaPipe 1 in
   95 of 95). This was planned as a separately reported variant of T1 and has not been measured as a lock.

**Next step (needs the owner's approval; not started):** a new design that uses the person detector only as an
identity sensor (when a second person is near the patient, pause measurement), not for speed. It carries the COCO
licence caveat, and it would be judged on the same IL criteria with the owner's new recordings as the held-out test.
Until then, today's camera is unchanged for everyone, and the wrong-person risk stays an **unconfirmed** finding,
pending the targeted recordings.

## 11. Change to the baseline (26 Dec 2026)

- **Patients now run one-person mode** (owner decision, for skeleton stability; see
  `2026-12-25_skeleton-jitter-root-cause-criteria.md`).
- **Identity composites, one-person with the guard (replay V = −4) against the former two-person camera:**
  - wrong frames outside substitution: 196 against 248;
  - reps involving the wrong person: 1 against 4;
  - the fast walk-past protection is lost: 6 / 16 wrong frames against 0.
- **The identity issue stays an open safety blocker.** The targeted recordings (`IDENTITY-P0-RECORDING-PROTOCOL.md`)
  are now to be judged against one-person mode.
