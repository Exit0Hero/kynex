# Stricter re-acquisition (switch HR): impact against ground truth (25 Dec 2026)

The switch `hardenedReacquisition` (72837eb, test accounts only since f68fbcc) compared with it off (the patient
behaviour). Replays through the app's own `SubjectContinuity`; the bench tools take `HARDENED=1`.

## 1. The changed frames on the 101 recorded clips (RECORDED VIDEO)

At confidence 0.5, 1 260 frames change, in 88 episodes on 18 clips. The 2 606 reported earlier was the total over two
extraction settings. **The stricter check never selects a different person.** It only changes whether a person is
accepted:
- 1 162 frames: it holds back a person the old check accepted. 1 001 of these come from the new size-break rule.
- 98 frames: it accepts a person sooner.

Ground truth: there are no per-frame identity labels for these clips. I looked at the middle frame of every episode
in the original video, with the accepted pose's outline drawn on it. This is a visual check by Claude, not
owner-confirmed annotation, and each episode is judged on one frame.

| Classification | Episodes | Frames |
|---|---|---|
| Regression: held back the only person in the picture (false rejection) | 58 | 1 061 |
| Regression: held back the real exerciser while a poster or bystander was in view | 7 | 53 |
| Regression: accepted a person printed on a poster | 2 | 11 |
| Improvement: accepted the only person sooner | 12 | 68 |
| Improvement: held back a poster person the old check accepted | 4 | 32 |
| Improvement: accepted the real exerciser sooner with others in view | 2 | 19 |
| Inconclusive: two real people exercising together (dr-squat-3) | 3 | 16 |
| **Total** | **88** | **1 260**: 1 125 regression (89 %), 119 improvement, 16 inconclusive |

Most of the false rejections are in shoulder clips. **Correction (same day,
2026-12-25_pose-aware-identity-criteria.md):** the cause is edit cuts in those stock videos (a wide shot jumps to a
close-up of the same person) and torso points that are not reliably visible. Raising the arms is not the cause.

## 2. Measures

| Measure | Off (patients) | On (test accounts) | Ground truth |
|---|---|---|---|
| Built two-person videos: frames with a wrong or unknown person selected (3 520 frames, 4 sets) | 637 | **211** | by construction |
| Built videos: switches from the patient to a wrong person | 6 | 5 | by construction |
| Built videos: patient frames selected | 2 602 | 2 601 | by construction |
| Real clips: frames with a person candidate that are accepted (30 229) | 77.2 % | **73.7 %** | none (availability only) |
| Real clips: recovery after a ≥ 1 s loss, median / p95 | 200 / 2 333 ms | 200 / **7 133 ms** | none (timing only) |
| Rep counting, 36 labelled clips: exact / total error | **29 / 23** | 28 / 28 | human count labels |
| False full reps, 13 negative clips | 0 | 0 | human labels |

The rep-count change is one clip: dr-squat-3, two people squatting together, hand count 6. Off counts 6, on counts 1.

Per built-video scenario, the gain comes from:
- "larger entrant": 39 → 0 wrong frames;
- "substitution": about 100 → 0 unknown frames on three sets, and 103 → 66 on the fourth;
- "overlap": 76 → 39 wrong frames on one set.

These built videos are composites of demo clips, not real multi-person homes. The tool's own reserved replay
(2026-12-25_subject-audit.md) showed no gain on unseen composites.

## Conclusion

The stricter check fixes synthetic substitution and large-entrant cases. On real footage it mostly refuses the only
person in view, slows recovery (p95 +4.8 s) and loses one labelled clip's count. It stays off for patients. Whether to
keep it on for test and clinic-demo accounts is the owner's decision. Its two attempts are used, so it is not tuned
further here.

## Owner decision (25 Dec 2026)

The switch is now off for every account, including test and clinic-demo accounts. The code is kept as a research flag,
switched on only on a test device with `?camhr=1` (and off again with `?camhr=0`). Its effect on patients is unchanged:
it was already off for them.
