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
