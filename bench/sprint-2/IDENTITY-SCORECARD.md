# Days 2-3 identity scorecard (frozen 30 Dec 2026, before any candidate was built or scored)

Every identity candidate is scored on all rows below, on **development data only** (`SPLITS.md`). A candidate passes
only if **every** row passes. Pass marks come from the approved plan (Day 2-3 criteria) and the project head's
Day 2-3 message; none is relaxed later. A candidate that fails stays off and is written up (at most two attempts).

Candidates are built as switches in `lib/motion-experimental/` or the app's camera chain, **off by default and off for
regular patients**. Each is scored on top of the whole-rep check (the test-account setting), because a frame flagged as
doubtful must also void any rep that spans it.

| # | Measure | Data | Baseline (Sprint 1) | Pass mark |
|---|---|---|---|---|
| 1 | Other-person frames reaching measurement | identity composites, all 6 sets, scenarios other than substitution | 196 | **at most 98** (plan) |
| 2 | Contaminated reps | composites, all scenarios | 0 (whole-rep on) | **0** (plan) |
| 3 | False coaching warnings = faults raised on or within 1 s after an other-person frame | composites | 0 | **0** (plan: contaminated measurements 0) |
| 4 | False interruptions, real clips | 65 single-person clips | baseline from harness | reps discarded **at most 2 %** of counted reps (plan); patient frames newly held **at most 2 %** |
| 5 | False interruptions, composites with no takeover | alone, background, reflection, disappear | no rep lost | **no rep lost** (Sprint 1 rule) |
| 6 | Measurement coverage: patient frames measured / patient frames present | composites (truth by construction) | baseline from harness | **drop at most 5 percentage points** |
| 7 | Measurement coverage, real clips: frames measured / frames with a pose | 65 clips | baseline from harness | **drop at most 2 percentage points** |
| 8 | Counting accuracy | 65 clips, patient-equivalent scoring | exact 28 of 36, total error 24, 0 false reps on 14 no-exercise clips | **no worse on any of the three** (plan) |
| 9 | Skeleton stability | form sweep, 2,160 synthetic (peak error median/95th), standing jitter where available | identical to baseline | **no worse** (requirement 3); a candidate that only withholds frames must leave every pose value byte-identical |
| 10 | Phone latency | laptop cost per frame as proxy; phone measured later | 0 | laptop **at most 0.05 ms per frame** (Sprint 1 standard); phone **at most 5 ms per frame added** (plan), **pending until measured on the phone** |
| 11 | Switch off | frozen regression | 12 of 12 identical | **12 of 12 identical** |

Rows 1-7 are computed by `bench/sprint-2/identity-scorecard.ts`; rows 8-11 by the frozen regression and the existing
benches. The 8 locked held-out clips and future take-2 two-person recordings are **not** used here; they are run once,
on Day 7, for the candidate that passes.

No candidate may use face recognition, a stored biometric identifier, or cloud processing (owner constraint). Any
per-session signal lives in memory for the session only.
