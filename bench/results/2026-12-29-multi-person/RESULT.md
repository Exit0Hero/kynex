# Native multi-person pose with whole-rep identity check (MP): FAILS. Closed after one attempt (29 Dec 2026)

Criteria frozen before any run: `CRITERIA.md` (827ff83). Bench-only: replay V = -7 (`adaptive-replay.ts`),
`eval-videos.ts MP=1`, `pipeline-cost.mjs MODES=pose,pose2`. Not in the app; the patient camera is unchanged.
Evidence: RECORDED (21 composites with truth by construction; 65 real single-person clips); INTEGRATION (laptop,
charger, Turbo); PHYSICAL quoted (phone, 25 Dec). **No real two-person recording exists.**

| Rule | Today (one-person) | Two-person mode alone | MP candidate | Limit | Result |
|---|---|---|---|---|---|
| MP-1 wrong-person frames measured, outside swaps | 196 | 248 | **219** | ≤ 19 | **FAIL** |
| MP-2 committed wrong-person reps, incl. same-spot swaps | 1 (swap) | 4 (3 + 1 swap) | **0** (4 discarded by the whole-rep check) | 0 | pass |
| MP-3 real clips exact / total error | 28 / 24 | 29 / 23 | 28 / **29** | ≥ 28 / ≤ 24 | **FAIL** |
| MP-3 single-person clips with the same count as today | - | - | **88.9 %** (56/63) | ≥ 97 % | **FAIL** |
| MP-3 composites alone / background / reflection | - | - | B background 4 → 2, B reflection 4 → 1 | no loss | **FAIL** |
| MP-4 ROM peak vs today, matched reps (76) | - | - | median **2.6°**, 95th **8.5°** | ≤ 2° / ≤ 5° | **FAIL** |
| MP-5 recovery after the other person leaves | - | - | 0.07 s (2 crossings) | ≤ 2 s | pass |
| MP-6 skeleton still jitter | 1x | 1.74-2.27x (25 Dec, recordings) | same model output | ≤ 1.10x | **FAIL** (quoted evidence) |
| MP-7 laptop pose time p95 | 9.5-10.7 ms | 15.7-16.6 ms (1.5-1.65x) | same | ≤ 1.25x | **FAIL** |
| MP-8 phone frame time | 32.8 ms | 55.8 ms (1.70x, 25 Dec) | same | ≤ 1.10x | **FAIL** (quoted) |

Laptop during the run: JS heap 21-30 MB one-person vs 31-44 MB two-person. The two-person landmarks differ from the
one-person ones on every clip, which is also why the counts and angles shift (MP-3, MP-4).

## What this shows
- **The whole-rep check works for its purpose:** every rep containing the other person was discarded before being
  counted, including the same-spot swap, on two-person input. That idea is worth keeping (roadmap).
- **Native multi-person pose cannot provide the identity signal.** When a neighbour does the same exercise beside
  the patient or overlaps them, MediaPipe returns one merged body (same-ex overlap: 73 wrong frames, no second pose to
  react to), as the identity lock found on 25 Dec. The hold then never fires; only the whole-rep check saved the reps.
- **And it costs what one-person mode gained:** about 2x jitter, 1.5-1.7x frame time, different landmarks.
- **Why no second attempt:** six rules fail for reasons inside the model (blindness, jitter, cost), which no change to
  our rules can fix; per the owner's instruction this is documented and closed instead of optimised further.
