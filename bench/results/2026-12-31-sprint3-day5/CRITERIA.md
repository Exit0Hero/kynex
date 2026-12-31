# Sprint 3 Day 5: repeatability, minimum detectable change and weekly verdicts (criteria frozen before Day 5 code)

Row S3-8 of `docs/sprint-3/ACCEPTANCE-CRITERIA.md`, made exact. Tier: SIMULATED (synthetic people whose true range is
identical in both sessions) and UNIT. Measurement noise only: a person's own day-to-day variation is not in it, so
every number here is an engineering estimate until the real-person test-retest study (C2, PENDING).

## Study (`bench/sprint-3/repeatability.ts`)
- Exercises: squat, arm raise (alternating), marching. People: full range (squat 90, arm 145, marching 75 deg) and
  limited range (squat 30, arm 50, marching 35 deg; below the counting edges, measured from episodes).
- Each pair: two sessions of the same person (same fixed peak), different seeds; all six disturbance sets; normal
  speed; 15 and 30 fps. Development pairs: seeds 201-220 against 301-320. **Judged pairs: seeds 501-520 against
  521-540.**
- Path: the Day 2-4 path (trials from reliable episodes only, so partly seen, hidden and out-of-view movements are never
  used), summaries, records, comparison.
- Per exercise (full and limited pooled, all sets): SEM = SD(difference of the side's active-range medians) / sqrt 2;
  MDC95 = 1.96 x sqrt 2 x SEM, rounded up to 0.5 deg, derived on the development pairs and written into the engine as
  a SIMULATED table.

## Weekly verdicts (`assessment/compare.ts`, new function; existing `compareToBaseline` unchanged)
Inputs per side: the baseline record and the weekly records in order. Each record's side value is its active-range
median, used only if that summary is usable and has at least 3 trials. MDC95 from the table above. Rules, in order:
1. **insufficient confidence**: the exercise has no MDC95, the baseline or the latest week is not usable, or the
   latest week is not comparable with the baseline (other protocol or view);
2. **possible deterioration**: baseline minus latest more than MDC95;
3. **improvement**: latest minus baseline more than MDC95, and the latest is not within MDC95 of the week two before
   it (otherwise rule 4);
4. **possible plateau**: at least 3 weekly records, an earlier week was more than MDC95 above baseline, and the last
   three usable weeks are all within MDC95 of each other;
5. **stable**: otherwise.
Every verdict carries `label: "engineering estimate"`, `tier: "SIMULATED"`, `clinicallyValidated: false`, the numbers it
used and its reason. Adherence (sessions done or missed) is not an input (by design, checked by test). No verdict
wording says correct, safe, good, normal, better or worse.

## Rules
| Rule | Pass when |
|---|---|
| S3-8a | SEM and MDC95 reported for squat, arm raise and marching, full and limited people, on the judged pairs |
| S3-8b | false change on judged pairs (the weekly verdict says improvement or possible deterioration although nothing changed): at most 5 % per exercise |
| S3-8c | each of the five verdicts produced by a unit test; every verdict labelled "engineering estimate"; adherence not an input (test) |
| S3-8d | pairs with no usable measurement reported as "insufficient confidence", never as a change |

Plus G1, G2 identical with every switch off; G3; G5. At most two attempts per rule; failed rules recorded and kept.
