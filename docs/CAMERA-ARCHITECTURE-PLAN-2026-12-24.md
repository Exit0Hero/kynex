# Camera architecture plan: what is left, what to close (24 Dec 2026)

Requested by the owner on 24 Dec 2026. **A plan for review only: nothing in it is built until the owner approves it.**
PR #60 is not merged. Every number is quoted from the evidence files named; nothing here is newly measured unless it says so.

## Where we stand, in five lines

1. **Speed is "usable", not fast.** On the test phone (iQOO Neo 9) the pose model takes 54–57 ms, giving 13–15 skeletons
   a second, with 84 ms typical and 121 ms worst-case delay from camera to screen. The camera itself delivers only 20 fps
   in indoor light (50 ms exposure).
2. **The biggest single cost is safety.** Looking for two people (so a second person can never be counted) costs 69 % more
   model time than looking for one. That is 41 % of all model time.
3. **The skeleton's wobble comes from the model's points, not our drawing.** Thigh length jumps 10–30 cm within a
   movement. Our drawing filter is already near the best possible (about 50 % less jitter for about 3 ms delay).
4. **The missed reps we found on the phone all fall on 0.9–1.2 s gaps with no skeleton** (lunges, 24 Dec). After a gap of
   1 s or more, the app makes the person re-establish their starting position.
5. **There is still no independent measure of truth.** We have no human-timed rep labels and no goniometer
   measurements. Everything has been tested on one phone, one person and one room. Nothing has reached the clinical tier.

## The nine areas: proposal, how it differs from what failed, verdict

| # | Area | What already failed or was decided | Proposal now | How it differs | Verdict |
|---|---|---|---|---|---|
| 1 | **Multi-model orchestration** (several models live, picking or blending) | PR #14 (175 commits) excluded 12 Dec. Movement Lab runs one model at a time. Rule: one authoritative live model. Two models on a 2-core phone "are in direct conflict". | **Close for the patient app.** Keep it in Movement Lab for offline comparison only. | No live variant left that the phone can afford. | **Close** |
| 2 | **MoveNet Lightning / Thunder** | As a second "checker": never ran within the time budget (10 Dec). Thunder 187–259 ms. MoveNet's 17 points cannot confirm or contradict our 33 (D-35). 6–7 s start-up (D-26). No phone measurement. | **Close as a checker.** Do not adopt it as the main model either: it has no heel or toe points, which calf raises and foot checks need. | – | **Close** |
| 3 | **Lightweight person detection** | SSD MobileNet detector: about 50–55 ms on the phone's GPU against an 8.7 ms budget; saw 1.7–2 people when one was there (rejected, D-23). | **Close as a separate model.** The cheap way to know "is someone else here?" is the pose model's own two-person mode run less often, which is area 4. | Not a new model. | **Close** (folds into 4) |
| 4 | **Safe adaptive single-person inference** (look for one person, check for a second only sometimes) | 14 Dec: 31–36 % faster but more wrong-person frames. 24 Dec port, two attempts: wrong-person frames fixed (0). But it lost the patient too often when people overlapped (86 vs 94–98 % available), missed one rep with a mirror, and was only 21 % faster (25 % required). | **Park.** Both permitted attempts are used. Reopen only as a new, separately approved item, and only if area 9 shows real patients' phones are too slow. | A new attempt would need a different safety signal (for example a check every N frames regardless of the picture), not the picture-shape gate already tried. | **Park** |
| 5 | **Camera exposure and 30 FPS** | Asking for 30 fps is granted but still delivers 20 fps (24 Dec). Forcing 25 ms exposure gives 30 fps (14 Dec), but the owner's rule is "no forced manual exposure", and the model can use only about 15–18 frames a second anyway. | **Close.** More camera frames help only once the model takes under about 33 ms, which no option here reaches. | – | **Close** |
| 6 | **GPU inference optimisation** | Worker thread: three tries (14 Dec, 24 Dec ×2). Fewer screen freezes, but never lower delay (best 87/127 vs 84/121 ms) and no more frames. Heavy model: too slow and read an arm 20° low. RTMW3D: needs about 1.24 GB free RAM against 0.6 GB available. | **Close the worker** (no attempts left). **One option left: device tiering**, i.e. the Lite model (32/44 ms on desktop against 47/61 for Full, 10 Dec) only on phones measured too slow at session start. | Not parallel models and not a worker: one model, picked once per session by measured speed. It needs its own counting check before any use. | **Conditional**, only if area 9 finds slow phones |
| 7 | **Remaining skeleton instability** | Drawing filters: closed after four failed attempts (6, 8, 22 Dec). Limb-swap guard: "no effect" on 36 real videos. Joint-jump guard: suppressed real squat reps. Display stabiliser attempts 1–2: failed. | (a) **Leg identity:** stage 1 done; stage 2 after review. (b) **New, highest-impact: the 0.9–1.2 s no-skeleton gaps that cause missed reps.** Find why the model drops the person there (fast lunge, side view, partial body) and whether the 1 s re-check can safely resume a rep in progress. | (b) targets **counting**, not drawing. No earlier attempt touched the re-acquisition rule. It is about keeping the patient's count right, not prettier lines. | **Do** (b) first; (a) continues |
| 8 | **Exercise-specific model selection** | Neck: full-body pose available only 19–32 % of the time. A face tracker was worse (yaw jumps up to 31°), so face-assisted counting stays disabled. Hand and face specialists: Lab only. Head framing: approved for test accounts only. Far leg side-on: available about 24 % of the time. | **Per-exercise camera settings, not per-exercise models.** One table that gives each exercise its framing (head / torso / full body), best view (front / side) and minimum visible joints, using the one model. | Earlier tries added models. This changes only what the one model is asked to see, which is already proven to work for neck framing on test accounts. | **Do**, after 9 starts |
| 9 | **Final accuracy, performance and production-readiness validation** | Synthetic bench and replay identity only. 22 Dec laptop counting: 27/36 clips exact, against total counts only (no human-timed reps). Goniometer protocol: draft, never run. One phone, one person. | **Build the truth set.** (1) A physio times every rep on 30–40 recorded clips: counting accuracy against a human. (2) Run the goniometer protocol for the main angles. (3) Test phones: low, mid and high Android, plus one iPhone. (4) 5–10 volunteers of different body types, clothing and lighting. (5) A 10-minute session per phone for heat and slowdown. (6) Release gates: crash and fallback rates, privacy, written sign-off. | Everything before measured the app against itself. This measures it against people and instruments. | **Do first**: it gates everything else |

## Priorities

| Priority | Work | Why first | Needs from the owner |
|---|---|---|---|
| **1** | **Truth set and device / people matrix (area 9)** | Without it no accuracy claim is possible, stage 2 has no proof beyond one person, and areas 4 and 6 cannot be decided. | Physio time to label reps; 3–4 phones; 5–10 volunteers with consent; approval of the goniometer protocol. |
| **2** | **Missed reps on no-skeleton gaps (area 7b)** | The only defect we have seen cost a patient real reps on the phone (3 missed lunges and 1 uncertain in one session, 24 Dec). | Approval to freeze criteria and use the existing private recordings. |
| **3** | **Leg identity, stage 1 review → stage 2** | Already built and passing; only review is missing. | Owner and physio review; later, approval to merge. |
| **4** | **Per-exercise camera settings (area 8)** | Needed anyway before the 11 inactive exercises can be validated and switched on. | Physio input on the best view per exercise. |
| 5 | Device tiering with the Lite model (area 6) | Only if priority 1 finds phones under about 10 skeletons a second. | – |

## Research to close now

Closing means: no more work, the code stays switched off (or is removed later in a clean-up PR), and the evidence stays in
the repo.

- Live multi-model orchestration and blending (PR #14 line).
- MoveNet Lightning and Thunder as live checkers (all `secondary*` switches).
- A separate person-detector model (SSD and similar).
- Worker-thread inference (three attempts, no delay benefit).
- Requesting 30 fps, and forced manual exposure.
- Further drawing filters (display smoothing, display stabiliser parts other than leg identity).
- Limb-swap guard, joint-jump guard (all variants), and measurement side continuity.
- MediaPipe Heavy and RTMW3D for the live app (accuracy and memory).
- Face-assisted neck counting (until a new, separately approved design).

## Risks and limits of this plan

- The priority order assumes the 24 Dec phone findings are typical. Area 9 may change it.
- Volunteers' videos are personal data. They need consent, must stay out of Git and any external service, and need
  the owner's approval of where they are stored.
- Area 7b touches counting. It needs frozen criteria, the at-most-two-attempts rule, and must not count a rep that
  did not happen.

## Owner decision (24 Dec 2026)

The owner approved the priority order above ("Approve priorities"). Next steps:
- Priority 1: `docs/TRUTH-SET-KIT-2026-12-24.md` (what the owner and physio need to do).
- Priority 2: diagnosis and frozen criteria in `docs/camera-evidence/2026-12-24_missed-reps-dropouts-criteria.md`.
- The research items listed under "Research to close now" are closed.
