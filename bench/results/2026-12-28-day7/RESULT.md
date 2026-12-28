# Day 7 results (28 Dec 2026; criteria frozen in CRITERIA.md, 8c7a5c1, before any run)

## Locked test set: 31 clips never used for tuning (RECORDED VIDEO, counts labelled by people)
Only **8** of the 18 exercise clips carry a usable count label; 13 clips contain no exercise.

| Engine | Exact counts (of 8) | Total count error | False reps on 13 no-exercise clips |
|---|---|---|---|
| Original Kynex camera (`lib/motion`) | 3 | 23 | **2** (dr-calf-raises-12) |
| Patient setting today | 3 | **19** | **0** |
| Candidate (patient + SU, RR, LR fixes, all off) | 3 | 19 | 0 |

- **V1 pass:** 0 false reps on the negatives. **V2 pass:** the candidate equals the patient setting.
- Per clip: patient better on dr-squat-3 (0 → 5 of 6) and dr-squat-11 (0 → 4 of 4); worse on **dr-squat-13
  (5 of 5 → 0)**; squat-10, squat-12 and calf-raises-11 are missed by every engine.
- 8 labelled clips is far too few for a percentage; treat this as a direction, not an accuracy figure.

## All 65 clips (includes development clips, so it flatters both modern engines; context only)
| Engine | Exact (of 23 labelled) | Total error | False reps on negatives |
|---|---|---|---|
| Original | 8 | 47 | 2 |
| Patient setting today | 15 | 24 | 0 |

Patient better on 12 clips (mostly squats and lunges), worse on 2 (dr-shoulder-flexion-1 1 → 0 of 3; dr-squat-13).

## Synthetic suite, 2,160 sequences (SYNTHETIC)
| | Original | Patient setting |
|---|---|---|
| Precision | 100.0 % | 100.0 % |
| Recall | 95.4 % | 98.8 % |
| False reps | 0 | 0 |
| Reps missed | 668 | 173 |
| Peak error (median / 95th) | 2.9 / 11.6 deg | 1.7 / 7.5 deg |

Full tables: `V4-synthetic-original.md`, `V4-synthetic-patient.md`. Script: `bench/camera/locked-original.ts`.
