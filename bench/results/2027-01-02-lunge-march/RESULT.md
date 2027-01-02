# Lunge and marching recognition: result (2 Jan 2027)

**Status: both rules work and stay OFF for everyone.** Test links: `?camlu=1` (lunge), `?cammo=1` (marching). Counts by eye are mine, made from pictures before each engine run. RECORDED VIDEO, not independent, not clinical.

## Why lunges were missed (first case, MM-Fit w20: 2 of 9 counted)
| Step | Verdict |
|---|---|
| Pose estimation | Good: the knee bend was read at 72 to 88 degrees every time |
| Angle calculation, thresholds, filtering | Not the cause. Depth limits unchanged |
| **Camera-angle check** | **The cause.** Below 35 degrees of turn it stopped all counting. 6 lunges were never looked at, 1 was seen and rejected because the check cut in halfway |
| Repetition logic | Second fault: one foot ahead was judged only at the deepest picture. A one-picture left / right swap fakes that picture |

**Found on the way:** the lunge counter accepted ordinary squats once the person was turned (10 of 10 in many sets).

## Why marching counted sitting
Each hip was judged alone. Sitting or squatting bends both, so each leg got a step.

## Lunge results
| Recordings | By eye | Today: right / false | New: right / false |
|---|---|---|---|
| Development, 4 sets: side-on, at an angle, straight front | 43 | 26 / 0 | **43 / 0** |
| **Unseen, 6 people or sessions** | 72 | 71 / 6 | **72 / 2** |
| Earlier phone sessions, 4 (no count by eye) | - | 54 | 54 (one session 1 more, one 1 fewer) |
| Squats run as lunges, development (MM-Fit 15 sets, phone 7, clips 3) | 0 | 91 false | **1 false** |
| **Squats run as lunges, unseen, 6 sets** | 0 | 42 false | **0** |

## Marching results
| Recordings | Today | New |
|---|---|---|
| Genuine one-leg lifts, 2 public-domain clips, one or two men | 9 | **9** |
| Simulated marching, 120 settings | 960 | **960** |
| Squats, development (MM-Fit 15 sets) | 285 false | **0** |
| **Squats, unseen, 6 sets** | 114 false | **0** |
| Sitting, standing up, push-ups, seated presses (3 stretches) | 10 false | **0** |
| **Lunges, standing and rest, unseen, 6 sessions** | 53 | **1** (he does lift one knee) |

## Limits
| | |
|---|---|
| L1, M1, M2, M3, M4 | Met |
| L2 no added false count | **Missed:** 1 walking in behind a plant (lunges-9), 1 phone squat |
| L3 no change on earlier recordings | **Missed:** one phone session 19 to 18, not yet explained |
| L4 unseen | 72 of 72, but **missed by 1**: shaking out a foot is counted as a lunge (w00, 64 s) |

## What this does not show
- All unseen lunges were turned enough for today's check. The gain at an angle and straight on rests on **two development people**.
- Genuine marching has very little real video: no older people, no low steps, nobody marching on the spot for a full set.
- w10 looks like the same man as w01. The split is by session, not proven by person. w19's squats were run once during development by mistake; its lunges were not.
- One correction more than the usual two attempts was made, before any unseen recording was opened.
- A left / right swap also fakes the reported depth (knee read as 52 to 58 degrees for a moment). Not fixed: measurement work.

Sources: MM-Fit (CC BY 4.0, Zenodo 7672767); DVIDS 551850, 551854 (public domain). Videos and body points stay outside the repository.
Repeat: `bench/camera/foot-picture/compare.ts <exercise> <option> <files>`; one recording step by step: `trace.ts`.
