# Missed reps on short dropouts: diagnosis and frozen criteria (24 Dec 2026)

Priority 2 of `docs/CAMERA-ARCHITECTURE-PLAN-2026-12-24.md` (priorities approved by the owner, 24 Dec 2026). These
criteria are frozen **before** any experiment. At most two attempts per candidate.

## Diagnosis (RECORDED VIDEO: phone diagnostics files, 24 Dec)

Each dropout has two parts.

1. **The pose model returns nobody** ("missing"). In the frame just before, the person was seen with full confidence
   (visibility 0.99–1.00 on all key joints). The gap typically lasts 0.5–1.2 s, mostly while rising from a lunge with a
   bright doorway behind.
2. **Our identity guard then holds the skeleton back** ("withheld") for 0.3–0.5 s while it re-confirms the same person.
   After a gap of 1 s or more (`MAX_GAP_MS = 1000` in `subject-continuity.ts`), `ReacquisitionReadiness` marks the
   next frame `reacquired`. The tracker drops the rep under way and asks for the starting position again.

No-skeleton time per session (seconds, by guard state; script `gapsplit.cjs`, private files):

| Session | Length | Model saw nobody | Guard re-checking | Guard: several candidates / overlap / ambiguous | Gaps 0.3–1 s / 1–2 s / over 2 s | Reps |
|---|---|---|---|---|---|---|
| Lunges, morning (3 missed, 1 uncertain) | 201 s | 9.3 | 6.9 | 2.1 | 7 / 3 / 2 | 15 |
| Lunges, night (20 / 20) | 88 s | 2.5 | 6.4 | 5.3 | 4 / 0 / 2 | 20 |
| Calf raises, night | 138 s | 8.4 | 11.6 | 3.8 | 3 / 0 / 5 | 6 |
| Squats, evening (10 / 10) | 33 s | 0 | 1.8 | 0.1 | 0 / 0 / 1 | 10 |

The model runs with MediaPipe's default confidence settings: detection, presence and tracking all 0.5
(`pose.ts:46-48`). These have never been tested.

## Candidate A: model confidence settings

**Change.** Lower `minPoseDetectionConfidence`, `minPosePresenceConfidence` and `minTrackingConfidence` from 0.5. The
grid is fixed in advance: {0.3, 0.4} for each, tested together (2 settings). Nothing else changes: still one model and
two-person mode.

**Why it differs from earlier work.** No earlier experiment touched these settings. It adds no model, no thread and no
guard.

**Test (RECORDED VIDEO, laptop).** Re-extract poses with each setting from:
- the 95 drive-library clips;
- the 9 owner recordings (`data/exercise-recordings`).

Then run the existing counting evaluation and display bench.

**Frozen acceptance, all required:**
- **A-1** Frames with no skeleton while a person is clearly in view (person present in the 0.5 extraction within 1 s
  on both sides): cut by at least 30 %.
- **A-2** Wrong or extra people: frames where two candidates are reported when one person is in view do not increase
  by more than 10 % relative, and there are no new "accepted" frames in the first second before a person enters.
- **A-3** Counting on the labelled clips: no clip gets worse (exact 27 / 36 or better, total count error 29 or lower).
- **A-4** Model time per frame: no more than 5 % worse (desktop GPU; phone confirmation later).
- **A-5** Joint accuracy proxy: moving error p95 per clip no worse than 1.02 times the 0.5 setting (display bench).
- **A-6** Before any default change: one phone session on the owner's next recording day (lunges). It may be combined
  with the truth-set recordings, so there are no extra phone tests just for this.

## Candidate B: keep a rep in progress across a short, verified gap

**Change.** When the patient returns after a gap of 1–2 s, and the identity guard's existing quick recovery passes
(same position, same body size, no size doubt, one candidate), the rep under way is kept instead of dropped. Gaps
over 2 s, any size doubt, any second candidate, or a full re-acquisition still drop it, as today.

**Why it differs from earlier work.** No earlier attempt changed the re-acquisition rule. It changes no drawing, no
model and no detection. It only stops throwing away a rep the patient really did.

**Test (RECORDED VIDEO + UNIT).**
- Replay the phone diagnostics files through the tracker (`replay-diag.ts`).
- Run the composite two-person videos (`adaptive-composite.mjs`: crossing, overlap, swap, mirror) through the full
  guard and tracker.

**Ground truth.** A human count of the lunges in the morning screen recording (`data/diag-2026-12-24/lunge1-screen.mp4`)
and of the composite clips, with each rep's time. The app's own count is never used. The owner or the physio
confirms the morning count before acceptance.

**Frozen acceptance, all required:**
- **B-1** Morning lunges: at least 2 of the 3 missed reps counted, and the uncertain one not turned into a false rep.
- **B-2** No rep counted that the human count does not have, on any replayed phone file or library clip.
- **B-3** Composite two-person clips: zero reps credited across a person change (substitution). The number of
  wrong-person frames does not rise.
- **B-4** Existing tests unchanged, except tests that assert the old drop rule. Each changed test is listed with the
  reason.
- **B-5** Squats, calf raises and every clip without a 1–2 s gap: identical counts and rep timings.

## Order

A first (no counting rule changes). B is measured on top of whichever A setting passes, or on the current setting if
A fails. Results, pass or fail, go in this file.

## Candidate A, attempt 1 result (25 Dec 2026): FAILS A-2 and A-3

All three settings were extracted fresh: the same 101 recordings, two-person mode as the app runs, laptop GPU,
running in parallel so the load was equal. Files: `data/poses-conf-{0.5,0.4,0.3}`. The three settings change
`minPoseDetectionConfidence`, `minPosePresenceConfidence` and `minTrackingConfidence` together.

| | 0.5 (shipped) | 0.4 | 0.3 |
|---|---|---|---|
| **A-1** frames with no skeleton inside 0.5's in-view gaps (1 992) | 1 992 | 1 160 (**−42 %**) | 868 (**−56 %**) |
| New empty frames where 0.5 had a person | – | 564 | 604 |
| **A-2** frames with two candidates | 807 | 913 (**+13 %**) | 929 (**+15 %**) |
| A-2 person reported in the second before the first 0.5 detection | 0 | 55 | 91 |
| **A-3** labelled clips exact / total count error (36 clips, 82 reps) | **29 / 23** | 27 / 27 | 28 / 27 |
| False full reps, 13 negative clips | 0 | 0 | 0 |
| **A-4** model ms median / p95 (laptop GPU) | 41.8 / 83.6 | 42.5 / 87.3 (+1.7 %) | 42.7 / 88.0 (+2.2 %) |

- A-1 pass, **A-2 fail, A-3 fail**, A-4 pass. A-5 was not run because the candidate already fails.
- Lower settings return more frames, but worse ones: counting gets worse, more extra candidates, and some people are
  "seen" before they are in the picture. More detected frames is not more accuracy.

## Candidate A, attempt 2 (frozen 25 Dec 2026, before running)

The extra candidates come from the person **detection** threshold. Dropouts are the model withdrawing a tracked person
(**presence** and **tracking** thresholds). Attempt 2 separates them:
- `minPoseDetectionConfidence` stays at **0.5**;
- `minPosePresenceConfidence` and `minTrackingConfidence` become **0.3**.

Same recordings, same frozen A-1 to A-5, compared with the same fresh 0.5 extraction. If attempt 2 fails, candidate A
closes and the setting stays at 0.5.

## Correction (25 Dec 2026): candidate B is not a new experiment, and is withdrawn

Candidate B above duplicates the **brief pose loss rule**, already tried on 24 Dec
(`2026-12-24_brief-loss-criteria.md`, commit ad7d644): it is the same rule (keep a rep across a 1–1.5 s same-lock gap
when it had reached depth).
- That attempt recovered 1 of the 3 missed morning lunges (62.1 s), and failed its gate.
- At 79.1 s the person returned standing, outside the identity gate.
- At 174.4 s the loss began before the bottom of the rep.

A further attempt could only pass by loosening the identity gate or inventing the unseen part. Neither is approved.
Re-running it here would be the same experiment under a new name, so **candidate B is withdrawn**. The brief-loss rule
stays off (code kept, `briefResume` / `briefGapResume`). Switching it on for the one case it recovers remains the
owner's decision.

The remaining lever for these misses is fewer model dropouts (candidate A, attempt 2 running).

## Candidate A, attempt 2 result (25 Dec 2026): FAILS A-1 and A-2. Candidate A is closed.

Detection 0.5, presence and tracking 0.3 (`data/poses-conf-d5p3t3`). It was extracted alongside a second copy of the
shipped setting (`data/poses-conf-0.5b`), so both ran under the same machine load; that copy is the fair baseline.

| | 0.5 (first run) | 0.5 (twin, same load) | Attempt 2 |
|---|---|---|---|
| **A-1** empty frames inside the in-view gaps (1 992) | 1 992 | 1 988 | 1 589 (**−20 %** against the twin; needs −30 %) |
| New empty frames where the first 0.5 run had a person | – | 111 | 291 |
| **A-2** frames with two candidates | 807 | 807 | 249 (−69 %) |
| A-2 person reported in the second before entry | 0 | 0 | **14** (needs 0) |
| **A-3** exact / count error (36 clips) | 29 / 23 | 30 / 22 | 29 / 23 |
| **A-4** model ms median / p95 | 41.8 / 83.6 | 27.3 / 47.7 | 27.4 / 47.4 |

- **A-1 fail, A-2 fail** (14 frames show a person before they appear), A-3 within limits, A-4 pass.
- **Noise floor**: the two runs of the *same* setting differ by 1 exact clip and 111 frames. Model time depends on
  machine load (41.8 ms with three runs in parallel, 27.3 ms with two). Differences of that size are not results.

> **Correction, 2 Jan 2027** (`bench/results/2027-01-01-extraction-integrity/AUDIT.md`): the "noise floor" was a fault in the extraction tool, which showed some videos' pictures in place of others'. With each video's own pictures the twin run equals the first run in every number (29 / 23, 0 extra empty frames).

- Side observation, not adopted: lower tracking thresholds cut two-candidate frames by about two thirds. MediaPipe keeps
  tracking instead of re-detecting. This is untested on the phone and is not a frozen criterion.

**Decision:** both attempts used, so candidate A closes. The confidence setting stays at 0.5. The missed lunges remain an
open limit of the model: the only remaining routes are better camera placement and lighting, or owner approval to
relax the identity gate. Neither is a code change made here.
