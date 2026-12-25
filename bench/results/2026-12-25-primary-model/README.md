# Primary model selection: MediaPipe Lite vs Full vs Heavy on the labelled recordings (25 Dec 2026)

Evidence tier: RECORDED VIDEO. The labels are rep counts annotated from frame strips before any engine output
(`bench/results/2026-12-20-drive-dataset/labels.tsv`). They are not human-timed reps and not a clinical reference.

**Inputs.** The same 95 drive-library clips, extracted on 21 Dec with each model on the same laptop GPU (one person, 15
fps): `data/poses-gpu-{lite,full,heavy}`, private. Patient-faithful replay through the current engine:
`node bench/camera/eval-videos.ts <dir> map.tsv+map-neg.tsv out.md labels.tsv`.

| Model | Labelled clips exact (36) | Total count error (82 reps) | False full reps, 13 negative clips | Desktop GPU model time, median (one person) |
|---|---|---|---|---|
| **Full (shipped)** | **28** | **24** | **0** | 13.8 ms |
| Lite | 27 | 27 | 1 | 13.5 ms |
| Heavy | 27 | 26 | 0 | 18.1 ms |

Full is 28 / 36 with error 24 today, against 27 / 36 and 29 on 22 Dec, from engine changes made since.

**Decision: Full stays the primary model.**
- Lite counts worse and adds a false rep, for no measurable speed gain on this GPU. On the phone it would save time (10
  Dec desktop wasm: Lite 32 / 44 ms against Full 47 / 61), but it is not justified unless a phone is measured too slow
  (plan, area 6).
- Heavy is slower and no better. It also read an overhead arm 20° low on a real recording (165acd7).

**Model roles (orchestration), all on existing evidence:**
- MoveNet Lightning and Thunder agree with Full on 98.6 % and 98.9 % of joint-frames (22 Dec, `2026-12-22-movenet-clips`).
  Every remaining miss in the labelled set is a refusal, framing, view, fastest-rep or two-person case, not a landmark
  error a second model could veto. They stay optional verifiers behind test switches, off.
- Face landmarker (neck): worse than the pose model's head points (yaw jumps up to 31°), so diagnostic only.
- Hand landmarker: Movement Lab only, with a handedness limitation (D-30).
- RTMW3D: offline reference only. Blocked by phone memory (needs about 1.24 GB free against 0.6 GB) and unresolved
  licence and checkpoint questions (D-29).
