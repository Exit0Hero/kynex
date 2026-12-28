# Re-acquired standing reference, attempt 2: PASSED (28 Dec 2026)

Criteria `CRITERIA-reacquired-reference-attempt2.md` (470077b, before code). Switch `reacquiredReference`, **off for
everyone**; test accounts can turn it on with `?camrr=1` (code RR in diagnostics).

**What it does:** after a re-acquisition (identity not established) the fresh placement is still required, unchanged.
Then, for an exercise with a standing reference: if the person reads within the steadiness tolerance (8 deg / 3 cm) of
the reference held before for 300 ms, that reference is used again; otherwise a fresh capture is taken, and while the
old one is held that capture must be still throughout (every sample within tolerance, not 80 %).

| Rule | Result | Evidence |
|---|---|---|
| R1 | **Pass**: sweep with the switch on: G1 0, G2 0, G3 0 of 192 (off: G2 36) | SYNTHETIC |
| R2 | **Pass**: a re-acquired person leaning 15 deg away gets a fresh reference after >= 1.4 s of capture, and both later bends read about 30 deg, not 45 | UNIT |
| R3 | **Pass**: switch off: sweep identical case by case, all 65 clips identical. Switch on: no clip changes at all (none of the clips has a re-acquisition in an exercise with a standing reference), so none moves away from its label and no negative clip gains a rep | SYNTHETIC + RECORDED VIDEO |
| R4 | **Pass**: 3 unit tests (`lib/motion-experimental/test/reacquired-reference.test.ts`), switch and test-link tests; `pnpm check`: see Day 3 report | UNIT |

**Limits:** the evidence is synthetic plus "no change" on real clips; no real recording exercises the path (a
re-acquisition during neck rotation, side bend, chin tuck, shrug, trunk rotation, back extension or calf raise). Before
it is offered to patients it needs a phone check: one such exercise with a deliberate step out of view mid-set.
The pre-existing H11 hazard (a first capture taken mid-movement) is not changed by this switch.
