# MoveNet Lightning / Thunder vs MediaPipe Full on the labelled recordings (22 Dec 2026)

Evidence tier: RECORDED VIDEO (agreement and cost only). No landmark ground truth exists, so agreement is not accuracy.
Identical inputs: 36 labelled clips (`labels.tsv`, including 13 calf-raise negatives), re-extracted
to PNG at 15 fps, width 480. MediaPipe Full landmarks are the corrected fresh extraction (`drive-fresh-np1`). MoveNet runs
through the app's own secondary worker and decoder (`artifacts/web/src/lib/secondary`, `decodeMoveNetRoi`), with the
person crop taken from MediaPipe's landmark box only (never its joint positions), wasm backend, headless Chrome on the
sandbox CPU. Not a phone and not a GPU: timings are relative only.

Reproduce: `pnpm --filter ./artifacts/web secondary-assets`, extract frames to `artifacts/web/public/zz-devdata/<id>/fNNN.png`,
`node bench/models/roi-clips.ts <pfDir> <clips.tsv>`, `vite --port 5199`, `PLAYWRIGHT_DIR=... node bench/models/run-clips.mjs
http://localhost:5199 <clips.tsv>`, `python3 bench/models/agree-clips.py`.

## Results (`agreement.txt`; joints compared only where MediaPipe visibility >= 0.5 and MoveNet score >= 0.3)

Calf-raise clips are excluded from the agreement table: 13 of 14 show cropped legs, hands or other exercises, where neither model
is meaningful (including them raises disagreement above 0.25 torso from 1.4 % to 4.6 % of joint-frames, all in those clips).

> **Correction, 2 Jan 2027** (`bench/results/2027-01-01-extraction-integrity/AUDIT.md`): the MediaPipe points used here were made on another computer with the faulty extraction tool and no longer exist. Mixed-up pictures could only make the two models agree less, so the reason for not adding MoveNet (they agree too often to help) is not weakened. Do not quote the exact percentages.


| | joint-frames | > 0.25 torso apart | median distance (torso lengths) | p95 |
|---|---|---|---|---|
| Lightning | 66,271 | 1.42 % | 0.038-0.057 by joint | 0.110-0.145 |
| Thunder | 66,433 | 1.07 % | 0.034-0.057 by joint | 0.086-0.137 |

Inference cost, median per frame on this CPU: MoveNet Lightning 27-30 ms, Thunder 103-111 ms; MediaPipe Full 46-190 ms
(same machine, per `eval-videos` detector time). Lightning adds roughly a quarter to a half of the primary's cost, Thunder
about doubles it.

A 14-frame visual sample of the largest disagreements (full-body clips only, low-resolution overlay) showed MediaPipe's
point off the body in several frames and both models near the limb in others. That is anecdotal; it is not an accuracy
measurement.

## Decision

Not activated by default. Reasons, in order: (1) the two models agree on 98.6 % (Lightning) and 98.9 % (Thunder) of joint-frames,
so a verifier would act on very few frames; (2) every remaining miss in the labelled set is a refusal, framing, view-gate,
fastest-rep or two-person-lock case rather than a landmark error, so a joint veto cannot recover those reps; (3) the cost is
not shown to be repaid on a phone. Thunder is not justified over Lightning at 4x the cost for a 0.35 point agreement gain.
The optional verifier stays available behind the existing test switches. A fair test needs per-frame ground-truth joints
(a labelled set) or a phone run, neither of which exists yet.

## Not done here

- The same comparison with RTMW3D on identical frames: needs the laptop GPU. This session has no way to run code on the
  laptop (file listing and copying only).
- Count-level effect of a MoveNet veto: the existing harness (`bench/assisted`) replays guard flags, not counts.
