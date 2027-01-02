# Sprint 3C acceptance criteria (frozen 31 Dec 2026, before any 3C code)

Limits are the original Sprint 3 limits or stricter. None is loosened.

## Data split
| Set | Seeds | Conditions | Use |
|---|---|---|---|
| Development | 101-340 | the six existing disturbance sets | diagnosis and design, any number of runs |
| Held-out block 1 | 901-940 | the six sets, plus two **unseen** sets U1 and U2 | attempt 1, run once after the code is frozen |
| Held-out block 2 | 941-980 | same | attempt 2 only, run once |

Never used before: seeds 901-980 and U1, U2. Seeds 501-540 are exposed and decide nothing here.
- **U1**, 24 frames per second: noise 0.0045, depth jumps at rate 0.05 and size 0.18 m, timing jitter 0.4, dropped frames 12 %.
- **U2**, 20 frames per second: noise 0.0055, depth jumps at rate 0.015 and size 0.35 m, three hidden periods of 600 ms
  (visibility 0.35, drift 0.03 m).

U1 and U2 are defined here and may not be run before the code is frozen. All data are SIMULATED. Every test session
starts with 10 seconds of standing still, as the baseline flow asks for; that time is not counted as test time.

## Rules
| Row | Rule |
|---|---|
| 3C-1 still person (S3-2b) | measured false movements at most **1 per 10 minutes**, for the squat, the arm raise and marching **each**, all sets pooled; and pooled over U1 and U2 alone; identity doubt or loss: 0 measured |
| 3C-2 resting limb | while the other limb moves (arm raise, marching, alternating): reliable false movements on the resting side at most **1 per 10 minutes** |
| 3C-3 detection kept (S3-2a, S3-2c) | movements of 10 deg or more found: at least **95 %** pooled, at least 90 % for every exercise and peak size (squat 10 to 40, arm raise 20 to 70 deg); active-range error median at most 1.7, 95th percentile at most 7.5 deg |
| 3C-4 noisy and hidden views (S3-6) | reliable movements beyond the frozen bands (6.5 / 6.5 / 15 deg): at most **5 %** per exercise on the occlusion and combined sets; hidden ones included: 0; share kept not below 74 % |
| 3C-5 repeatability (S3-8b) | false change at most **5 %** per exercise. Guards: the smallest detectable change, derived again on development data, is not wider than Sprint 3's (4.5 / 23 / 17.5 deg); a true change of twice that size is found in at least 80 % of pairs; "insufficient confidence" not above Sprint 3's share plus 2 points |
| 3C-6 arm raise accuracy (new; S3-4a stays failed) | (a) Shapley shares of the four error sources agree between two halves of the seeds within 5 points each, and the overlap between sources is reported as its own number; (b) reliable arm raises on the combined set: 95th percentile at most 7.5 deg at 15 and at 30 frames per second |
| 3C-7 nothing else changes | G1 and G2 identical with every switch off; 65 clips and 2,160 sequences unchanged with the switch on; `pnpm check` exit 0; added time at most 0.5 ms per frame |

Without an accepted standing-still step, no arm raise or marching movement may be marked reliable (unit test).

## Conduct
- Two attempts per rule at most. A held-out block is run once, whatever it shows. Block results are never used to choose values for the same block.
- Values are chosen for a stated physical reason and checked on development data, not searched for the best score.
- Passing means "GO for engineering use, simulated". Patients stay NO-GO until C1, C2 and approvals.
