# Camera intelligence assignment: progress ledger

Durable record for the 20 Dec 2026 master assignment ("Kynex master camera intelligence engineering assignment").
Resume from here; do not repeat completed items. Branch: `consolidate/camera-reconciliation-2026-12-19` (PR #60).
Evidence tiers as in AGENTS.md: SOURCE · UNIT/SIMULATED · INTEGRATION · RECORDED VIDEO · PHYSICAL · CLINICAL.

## 1. Baseline verified (20 Dec 2026, `570835c`, linux-x64, Node 22)

| Gate | Result |
|---|---|
| typecheck | pass |
| lib/motion | 41/41 |
| lib/motion-experimental | 1124/1124 |
| artifacts/web | 481: 469 pass, 12 skipped |
| artifacts/api-server | 221/221 |
| `bench:synthetic` (2,160 sequences) | precision 100.0, recall 95.4, full ok 90.7, peak err 2.9 / 11.6 deg, lag 115 / 130 ms: **the historical figures reproduce exactly** |

The brief's figures (1,124 / 221 / typecheck) match. The web count is 481 (469 pass), not stated in the brief.

## 2. Already done before this assignment (do not redo)

`docs/CAMERA-P0-AND-UNIFICATION-2026-12-19.md`: MoveNet "Failed to parse model JSON" root cause and fix (missing files
served as `index.html`; optional models can no longer stop the primary; asset integrity check in `check-dist`); one
engine (`lib/motion-experimental`) for every patient, Account toggle removed, server accepts its results.
`docs/CAMERA-RECONCILIATION-2026-12-19.md`: historical branch audit (section 4) and capability matrix (section 7).
PR #61: camera errors in the patient's language, one automatic reconnect.

## 3. Completed in this assignment

| Commit | Item | Evidence | Result |
|---|---|---|---|
| `6cf3944`, `a9b5d90` | Rep peak refinement on for every patient (false "not complete" on full reps) | SIMULATED + real public landmarks | full ok 90.7 -> 98.8%, peak err p95 11.6 -> 7.5 deg, counting unchanged (synthetic 2,160; real clips 100/100 combinations same rep totals). `bench/results/2026-12-20-peak-refinement-default/` |
| `6e9366d`, `22ee59f` | Exercise video lost at a camera reconnect; timeline had no disconnect/recovery events | UNIT (fake MediaRecorder; the drop test fails on the old code) | video kept in segments across a restart, played in order; "Camera disconnected" / "Camera reconnected" in the session timeline |

## 4. Blockers in this environment (minimum owner action in brackets)

- **(Resolved 20 Dec, see section 8)** No pose model file in the agent sandbox: Google's model host returns 403 from this workspace, so MediaPipe cannot run in a
  browser here. No latency, fps, numPoses, worker or model-variant measurement is possible from this workspace.
  [None needed: continue those items in the Codespace, which has internet, with headless Chrome + a fake camera, or
  on a device.]
- **Owner's recorded dataset** (`D:/dev/kynex-datasets`, about 92 files) is not reachable: this conversation's
  computer link has no folder connected. [Owner: connect that folder, or copy it into the Codespace outside git.]
- No phone or laptop camera access for this agent. PHYSICAL items stay owner-run.
- Public development clips (`bench/camera/inputs`, 4 clips, real MediaPipe landmarks) have **no ground truth**:
  usable for "nothing changed / nothing invented" checks only.

## 5. Findings recorded, not yet fixed

- Fast **partial** reps of small depth are missed ("movement too quick to be a rep"): synthetic squat fast, 17 of 71
  partial reps at 30 fps. Recorded attempts only; counts unaffected. Candidate fix: judge `minRepMs` on the time from
  the start threshold to the return threshold of the refined trace, or scale it by depth. Needs criteria first.
- Experimental engine processed about 2.7x fewer frames than the original in a software-rendered sandbox (QUOTED from
  the 19 Dec report; two-person detection is the suspected cost, +23 ms/frame QUOTED from 14 Dec phone data).
  **Highest-impact open item for latency**; needs the Codespace or a device to measure.
- Off-by-default improvements with synthetic evidence that now affect every patient if switched on: limb-swap guard,
  joint-jump guard, measurement side continuity (`camera-switches.ts`). Each needs its own criteria and replay check.

## 6. Remaining work (in order) and how to continue

1. Push this ledger's commits to PR #60 (done when section 7 lists the push).
2. Codespace: latency instrumentation run on the squat clip (headless Chrome, fake camera, pose model present):
   per-stage times, fps with `twoPersonDetection` on/off. Criteria first.
3. Fast partial reps (section 5).
4. Problem exercises (shoulder flexion, calf raise, chin tuck, neck rotation): need recordings; until then SOURCE
   review plus synthetic cases only, no threshold tuning without data.
5. Exercise validation matrix (all definitions in `lib/motion-experimental/src/exercises`), model inventory with
   licences (start from `bench/results/2026-12-10-models*`, `docs/camera-evidence/2026-12-14_rtmw3d-*`), TrueMotion
   gap analysis from public sources only, risk register, release assessment.

## 7. Push log

- 20 Dec 2026: 5 commits + benchmark tables pushed to PR #60 from the Codespace after typecheck, all tests (41 + 1124 + 478 of 490 web, 12 skipped + 221), `pnpm build` with check-dist (1370 files), bench typecheck and tests, replay identity 200/200 and both synthetic runs there.

## 8. Second session, 20 Dec 2026

**Where commands run.** The agent has its own cloud sandbox (Google model host blocked, no GitHub push) and drives the
owner Codespace through its browser terminal. Codespace: `codespaces-f9ef7e` (`probable-space-engine-pj6676w5p4rg264pr`),
2 vCPU, 7 GB, `/workspaces/kynex` on this branch. All model work now runs in the Codespace. Model files present there:
Pose Full (`public/models/pose_landmarker_full.task`, 9,398,198 B, sha-pinned by `pose-assets.mjs`), MoveNet Lightning and
Thunder (`public/models/secondary/*.json + .bin`, from `secondary-assets.mjs`). Not present: Pose Lite and Heavy (never
fetched by any script), hand and face landmarkers (`secondary-assets --regional` not run), RTMPose / RTMW / RTMW3D (no
weights in the repo; RTMW3D blocked since 14 Dec on licence clearance A3 and the RAM gate, D-29). Tools installed outside
the repo: headless Chromium 1148 (`~/.cache/ms-playwright`), playwright-core in `/tmp/claude/pw`, ffmpeg.

**Dataset access.** Google Drive folder `1Ea_fokWh2CloaCnLUMg8yr0wOTUHGYVu` ("exercise recordings" > "Exercise
recordings", about 97 items: Bicep Curls (1..10).mp4, calf raises, Shutterstock clips, .crdownload leftovers) is visible
in the owner Chrome (Google account u/2) but not to the Drive connector, and nothing can move it into the Codespace
without either a public port or Google sign-in inside the Codespace. **Blocked; owner action needed** (section 9 of the
report to the owner). Repository recordings used instead: 25 demo videos x 2 voice-overs (`public/exercise-videos`),
4 public pose clips (`bench/camera/inputs`), 71 distinct video paths in git history (not yet hashed).

**Commits (this session):**
- `7bb82eb` The 11 upstream camera exercises (f02d053) in the unified engine, not routed to patients; 36 exercises.
- (next) Recorded-video evaluation tools and results: `bench/results/2026-12-20-demo-videos/`.

**Measured:** numPoses 2 costs +22 ms per frame (+36%) of Pose Full CPU inference; 4 of the 9 rep-based moved
exercises count nothing or without their joints on their own demo video; leads on side-bend knees-bent corrections,
shoulder-abduction partials, sit-to-stand joint visibility.

**Next, in order:** (1) independent rep labels for the demo videos (owner or physio fills labels.tsv: id, reps) and
the Drive recordings once transferred; (2) two-person detection only when needed (numPoses 1 normally, 2 on a
periodic or suspicion check), with criteria on the multi-person replays; (3) side-bend knees-bent and
shoulder-abduction partial investigation on these landmarks; (4) sit-to-stand required-joint visibility; (5) holds in
`eval-videos.ts`; (6) GPU delegate and browser camera-path latency.

## 9. Third session, 20 Dec 2026 (Drive dataset)

**Drive dataset.** The owner connected the Google account that owns the folder to the Drive connector. Inventory: 98
items, about 2.08 GB (79 MP4 incl. 3 unfinished downloads, 16 WebM, 1 more unfinished download, 1 web page, 1 asset
folder). The connector downloads up to 10 MB: 50 videos (108 MB) are in the agent workspace
(`/home/claude/kynex-datasets/`, outside git); **42 larger videos (1.65 GB) are not transferred yet** (read-only rclone
remote `kxdrive:` in the Codespace waits for the owner's token). They are web clips (Physitrack, PT channels, iStock and
Shutterstock previews, 4 anatomy renders), not patient recordings. Details: `bench/results/2026-12-20-drive-dataset/`.

**Models in the agent workspace.** Pose Full, Lite and Heavy byte-identical to Google's (Full matches the app's pin),
from the npm package `@yosefsabag/mediapipe-pose` 0.5.3; Chrome with software GL. The agent can now run the shipped
model itself; the Codespace is still needed only to push.

**Labels.** 11 fixed-camera clips, 32 reps, counted by Claude from frame strips before any engine output.

**Results.** Baseline (Full): exact 6/11, |error| 19, 0 over-counts. Lite 3/11 (22), Heavy 3/11 (25). Fast squats
("too quick"): attempts 1-2 in `docs/camera-evidence/2026-12-20_rep-duration-criteria.md`: Squat (7) 0 -> 5 of 6 and
|error| 19 -> 12, but 2 synthetic duplicate partials; reverted, **owner decision needed**.

**Next:** owner decision on the fast-rep change; transfer the 42 large videos; side-view squat view gate (Squat 8);
person loss on lunges 7/8 (Lite re-detection idea); numPoses 1 with a periodic second-person check; holds in the eval.

## 10. 21 Dec 2026: fast reps fixed; RTMW3D evaluated offline

- **Dataset:** all 92 Drive videos now in the agent workspace (42 large ones copied read-only from the owner's laptop
  after the owner downloaded the folder); 6 of the 98 items are not videos (4 unfinished downloads, a saved web page and
  its asset folder); no duplicate hashes. 11 clips labelled; `Squat (7)` moved to `dev`.
- **Fast reps (pushed, d0263e5):** attempt 3c passes RD-1..RD-6: `Squat (7)` 0 -> 5/6, labelled error 19 -> 14,
  synthetic recall 95.4 -> 98.8% with 0 false reps, demo videos unchanged. Evidence:
  `docs/camera-evidence/2026-12-20_rep-duration-criteria.md`, `bench/results/2026-12-21-fast-reps/`.
- **RTMW3D (owner's laptop, RTX 5070 Ti):** 12.8 ms per frame on the GPU, 69 ms on a 24-core CPU, int8 slower;
  counting error 15 vs MediaPipe's 14 on the 11 labelled clips; 2D more robust where MediaPipe fails; depth too weak
  for the engine's orientation checks. Verdict: not primary, not on-device secondary; useful as an offline reference.
  `bench/results/2026-12-21-rtmw3d/README.md`.
- **Next:** label the 42 new clips for a real held-out set; the remaining Squat (7) miss; MediaPipe's side-view squat
  failure; numPoses 1 with periodic multi-person checks (the +22 ms cost); latency on the live pipeline.

## 11. 21 Dec 2026 (evening): bench made faithful to the patient path; lunge and calf-raise fixes

- **Side-view squats (pushed earlier, a3e9856):** re-measured on fresh landmarks: Squat (8) 1 -> 6 of 6.
- **Bench defects:** extraction shared one landmarker across videos (51 clips re-extracted; several "engine misses"
  were the bench); the evaluation skipped the patient's SubjectContinuity and PoseIntegrity (now on by default).
- **Fresh, patient path, cd33806 -> d24c2af:** dev |error| 14 -> 6 (exact 5 -> 7 of 10); validation 5/5 and held-out
  5/8 unchanged (the 3 held-out misses are framing/protocol: no still start, feet cropped, person leaving the frame);
  negatives: 1 false rep in 13 clips.
- **Rejected with evidence:** joint-jump guard in the patient path (held-out worse), picture cue in the side-view
  gate (false counts on replays), calf raises from any view, rest before the first rep.
- **Labels:** 13 calf-raise negatives, calf raises (11), lunges (1)/(5)/(12), shoulder flexion (1)/(4). Held-out:
  6 squats, calf raises (11), lunges (5).
- Evidence: `bench/results/2026-12-21-checkpoint/README.md`.
- **Owner decision needed:** count shoulder flexion filmed from the front (3D arm elevation reads 163-174 deg there,
  but the plane of the raise cannot be checked).
- **Next:** fresh clips for calf raises, chin tucks, neck rotation and lunges; lunges (7) orientation; two-person
  extraction of the labelled clips for subject-switch metrics; live latency.
