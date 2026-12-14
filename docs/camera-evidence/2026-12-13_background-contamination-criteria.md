# Background-track contamination: frozen criteria (2026-12-13)

**Frozen before implementation.** Base `11c9aa1`. Scope: `artifacts/web/src/lib/subject-continuity.ts`, plus `pose.ts` wiring for the readiness flag. Experimental engine only, test accounts only. Spatial continuity and body-size plausibility only, **not identity recognition**.

## Confirmed mechanism (trace of subject_001_bicep_curl_good_diagonal, live chain)

1. **5.7 s:** the model adds a small partial pose on the patient's own lower body (image torso scale 0.15 against the patient's 0.29, 0.7 torso lengths away, so outside OVERLAP). `pick()` learns it as a distractor.
2. **6.9 s:** a frame containing only that ghost interrupts the lock (`known-distractor`). The ghost lies within the continuity gate of the stale lock, and the distractor scale gate is 0.45–2.2×, so `lockAmbiguous()` is true.
3. **Re-acquisition then runs with `ignoreLock`.** The patient's own single pose is claimed by the ghost's distractor entry, and the entry moves onto the patient.
4. **The roles swap:** the 3-frame recovery later takes the ghost as the anchor, while the distractor entry follows the patient and is refreshed every frame, so it never expires.
5. **Result:** the patient is withheld as `reacq-only-distractors` for most of the next 25 s.

## Criteria

All synthetic tests use labelled people (`who`), so identity errors are independently known.

| ID | Requirement |
|---|---|
| BG1 | **Example A (ghost on the patient).** A small partial detection near the patient, intermittently alone, together with the patient, or absent, for 12 s:<br>- the ghost is never delivered;<br>- after the first 2 s, ≥ 80 % of frames containing the patient deliver the patient;<br>- no run of withheld patient-present frames is longer than 2000 ms. |
| BG2 | **Example B (substitution).** The patient leaves for ≥ 1 s and a similar-sized person appears at the patient's last position. The first delivered frame of the newcomer must carry `needsReadiness = true`. This covers the quick 3-frame recovery path as well as full re-acquisition. |
| BG3 | Any resumption after an unobserved gap of ≥ MAX_GAP_MS (1000 ms) carries `needsReadiness`. A gap < 1000 ms (brief occlusion) does not. |
| BG4 | **Example C (TV or reflection apart from the patient).** The patient is kept ≥ 95 % of frames, and the TV figure is never delivered. |
| BG5 | **Example C (overlapping).** A second detection within OVERLAP is withheld or kept; the overlapping figure is never delivered. |
| BG6 | With the patient gone, a ghost-sized detection (body 0.5) alone for 10 s is never delivered. |
| BG7 | All existing person-tracking tests pass unchanged: `subject-continuity`, `subject-selection`, `subject-reacquisition` (RQ1–RQ18 including QA rows). |
| BG8 | **Example D:** no reps are invented across gaps. The existing viewpoint-integrity and RQ18 engine tests pass unchanged; the experimental engine suite passes; `pose.ts` sets the tracker's re-acquisition flag from `needsReadiness`. |
| BG9 | The original engine is byte-identical; the 288 replays are identical to `11c9aa1`; experimental code is reachable only through the test-account engine choice. |

## Benchmark (36 dev videos, cached observations, live chain `live-chain.mts`, config A)

| ID | Requirement |
|---|---|
| BM1 | The baseline at `11c9aa1` is reproduced exactly from the cache. |
| BM2 | **Affected videos** = baseline tracking-layer loss ≥ 10 points (frozen list below). Their summed loss is reduced by ≥ 50 %. This is an engineering target. |
| BM3 | **Well-tracked videos** (baseline loss < 2 points): no video loses more than 1 point of accepted availability. |
| BM4 | Reported: the longest rejection episode, mean and max recovery time, `needsReadiness` count, ambiguous and overlap frames, and processing overhead. |
| BM5 | No identity accuracy is claimed: the videos have no identity labels. |

**Frozen affected list** (baseline loss in points; 8 videos; 25 videos are well-tracked at < 2 points, 3 are in between):
- subject_001: bicep_curl_good_diagonal (81.7), bicep_curl_bad_diagonal (76.1), shoulder_bad_side (64.6), shoulder_good_side (63.6), squat_good_side (22.5), squat_bad_side (12.2)
- subject_002: squat_good_side (37.0), squat_bad_side (15.0)

Held-out subjects 19–26 are not used.

## Reused constant (new purpose, disclosed)

`PROFILE_MIN` / `PROFILE_MAX` (0.75–1.33) is also used as the image-scale ratio a candidate must have to **continue a distractor entry** (association), and to make the lock ambiguous with a stationary distractor.

- **Rationale:** a remembered background figure (poster, TV, reflection, bystander) keeps its image size from frame to frame, so a candidate with a very different size is not that figure.
- This is an association gate, not identity.
- The continuity gate for the patient (0.45–2.2) is unchanged.

---

## Candidate result (appended after implementation; the criteria above are unchanged)

**Fix** (`subject-continuity.ts`, plus one line in `pose.ts`):
1. **Background-figure association needs a stable image size:** within PROFILE_MIN–MAX of the size when the figure was **first seen**. Comparing with the last-updated size let a chain of small steps absorb the patient (ghost 0.14 → 0.16 → 0.21 → patient 0.24).
2. **Lock ambiguity is judged per candidate:** a stationary figure makes the lock ambiguous only for a candidate of that figure's size.
   - The check runs in `pick()` before anything is learned. This keeps QA-D1 and QA-R2 passing; an earlier draft that narrowed the global ambiguity check broke them and was reverted.
3. **`needsReadiness` is set on any resumption after ≥ MAX_GAP_MS without a delivered frame,** through the quick path or full re-acquisition. `pose.ts` uses it in place of `lastReason === "reacquired"`.

**Synthetic tests:**
- BG2–BG7 pass. The full web suite is 306 pass, 1 fail, 3 todo; typecheck is clean.
- **BG1 FAILS:** 50 % of patient-present frames delivered, against ≥ 80 % required. The ghost is never delivered, and the longest withheld run is within 2 s.
  - **Cause:** BG1's pattern drops the patient from every 5th frame. Each drop is an interruption, and the preserved 3-frame recovery rule then withholds the next 2 patient frames.
  - The criterion is **not amended.** Meeting it needs either an owner decision to restate BG1 (old-to-new traceability) or a change to the 3-frame rule for single-frame dropouts, which this task did not authorise.

**BG8, BG9:** no file under `lib/` changed, so the engines, the 288 replays and the original engine are unchanged by construction. RQ18 and viewpoint-integrity tests are unchanged.

**Benchmark** (36 dev videos, cached, live chain config A; `derived/multiview-livechain-bgfix.json`):
- **BM1:** baseline reproduced exactly.
- **BM2:** affected summed loss went from 372.7 to 101.1 points, a **73 % reduction** (target ≥ 50 %). Per video, accepted availability before → after:
  - curl good diagonal 0.18 → 0.93
  - curl bad diagonal 0.24 → 0.90
  - shoulder good side 0.36 → 0.95
  - shoulder bad side 0.26 → 0.60
  - squat good side (subject 2) 0.63 → 0.91
  - squat bad side (subject 2) 0.85 → 0.95
  - squat good and bad side (subject 1) unchanged, at 0.73 and 0.86
- **BM3:** 25 well-tracked and 3 in-between videos unchanged (0.0 points).
- **BM4:**
  - longest rejection episode 25.5 s → 3.3 s;
  - readiness confirmations 4 → 8;
  - ambiguous and overlap frames 97 → 97;
  - processing 0.042 → 0.043 ms per frame (median).
  - Reps changed only on the two curl diagonal videos, from 1 to 3 and 0 to 2 full; that is more frames observed, not validated.
- **BM5:** no identity labels exist, so no identity accuracy is claimed.

---

## Amendment BG-M (owner-approved option 2, 2026-12-13): isolated missing frame

**Frozen before implementation, in a separate commit.** The original BG1 is unchanged: same pattern, same 80 % threshold.

**Definitions:**
- **M (isolated miss):** a frame with no candidate, or whose only candidates are known background figures, matched by stable size, that do not continue the lock better.
- **A (ambiguous):** a multi-person frame withheld as ambiguous, overlapping, lock-ambiguous, outside the gate or malformed. It is never treated as M.

**Rule:** after exactly one M, with the lock live (not already interrupted), the next frame resumes the lock without the 3-frame recovery only if all of the following hold:
1. it has exactly one candidate continuous with the lock that is not a known background figure, or `pick()` keeps the lock without ambiguity or overlap;
2. its capture time is ≤ SHORT_GAP_MS after the last delivered frame (timestamp, not frame count);
3. its body size is plausible against the patient's profile, by the existing check.

**When the rule doesn't apply:**
- If any condition fails, the existing recovery applies.
- If the size check fails, the eventual resumption also carries `needsReadiness`.
- Nothing is delivered for the M frame itself.
- The existing 3-frame recovery is unchanged for two or more consecutive misses, A frames, outside-gate frames and delayed frames.
- Readiness after ≥ 1 s is unchanged.

**New parameter: SHORT_GAP_MS = 250 ms.**
- **Rationale:** one missed frame at 10–60 fps spans 33–200 ms between delivered frames. 250 ms admits a single miss at ≥ 10 fps (the phone runs 13–15 fps), while a delayed or stalled frame (> 250 ms) falls back to recovery.
- **Sensitivity:** reported on the 36-video benchmark.

| ID | Requirement |
|---|---|
| BG10 | P P P M P P at 10, 15, 30 and 60 fps, and with ±30 % irregular intervals: every P frame is delivered; the M frame delivers nothing. |
| BG11 | P P M M P P: the first P after M M is withheld (3-frame recovery). |
| BG12 | P P A P P (A = an overlapping second person): the P after A is withheld (recovery). The overlapping figure is never delivered. |
| BG13 | P P M, then a different-bodied person (body 0.6) at the patient's place: never delivered without `needsReadiness` on its first delivered frame. |
| BG14 | P, M, then P more than 250 ms after the last delivered frame: withheld (recovery). |
| BG15 | The original BG1 passes, and the BG1 pattern also passes at 10, 30 and 60 fps. No ghost is delivered. |
| BG16 | BG2–BG9 and all earlier person-tracking tests pass. Benchmark: BM2 ≥ 50 % is kept, and BM3 shows no regression in the other 28 videos. |

### BG-M candidate result (appended after implementation)

**One added condition, disclosed.** The owner text says "primary-person continuity remains strong". It is implemented as at least 3 frames delivered in a row since the last acquisition, recovery or re-acquisition, reusing the existing recovery count. This only narrows the rule.
- Without it, two earlier frozen tests failed: `subject-continuity` "recovery requires three consistent observations after ambiguity" and `subject-selection` "after a withheld stretch, multi-person frames cannot resume tracking". In both, the lock had only one observation before the miss.
- No earlier test was changed.

**Tests:** the original BG1 passes unchanged, and BG2–BG15 pass. The full web suite is 313 pass, 0 fail, 3 todo; typecheck is clean. No file under `lib/` changed.

**Benchmark** (36 dev videos; baseline → 3b6c84c → BG-M candidate):
- **Affected summed loss:** 372.7 → 101.1 → 95.0 points, a **75 % reduction**.
- **Longest rejection:** 25.5 s → 3.3 s.
- **Readiness confirmations:** 4 → 8 → 11.
- **Ambiguous or overlap frames:** 97 → 97.
- **Other 28 videos:** no drop; 002_squat_bad_front rose 0.964 → 0.970.
- **Processing:** 0.042 → 0.045 ms per frame (median).
- **Reproducibility:** identical across reruns, timing excluded.

### Independent QA (2026-12-13): PASS on all frozen criteria

No frozen test was changed, no engine file changed, and the benchmark was reproduced (−74.5 %). The QA review disclosed these behaviour changes; none fails a criterion.
- **Same-sized newcomer stepping into the spot during one missed frame:** delivered immediately, without readiness. The base delivered it 2 frames later, also without readiness. Spatial continuity can't tell the two apart: an existing limitation, now 2 frames sooner. A different-sized newcomer triggers readiness.
- **Strictly alternating misses (P M P M):** every other frame is delivered. The base delivered none.
- **Contrived alternation of patient, other and miss at the same spot:** the "other" frames are delivered. The base delivered none.
- **Boundary:** a 250 ms gap resumes (inclusive), 251 ms does not.
- **A bystander growing beyond 1.33× its first-seen size** is no longer matched to its background-figure entry. No delivery regression was constructed.
