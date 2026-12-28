# Whole-rep identity check on the one-person camera (WR), attempt 1: PASSES all frozen rules (29 Dec 2026)

Criteria frozen before any run: `CRITERIA.md` (2613563). Bench-only (`WR=1` in `adaptive-replay.ts` V = -4 and
`eval-videos.ts`; `--whole-rep 1` in `run-synthetic.ts`; `WR=1` in `gap-sweep.ts`). **Not in the app**; patient camera
unchanged. Evidence: RECORDED (21 composites, truth by construction; 65 real single-person clips) and SYNTHETIC.

| Rule | Today | With WR | Limit | Result |
|---|---|---|---|---|
| WR-1 committed wrong-person reps, incl. same-spot swaps | 1 (swap) | **0** | 0 | pass |
| WR-2 form faults on wrong-person frames | 0 | 0 | 0 | pass |
| WR-3 wrong-person frames reaching the tracker | 196 | 196 | report | unchanged, as expected |
| WR-4a real clips exact / total error | 28 / 24 | 28 / 24 | ≥ 28 / ≤ 24 | pass |
| WR-4b single-person clips with the same count | - | 100 % (63/63) | ≥ 97 % | pass |
| WR-4c composites alone / background / reflection | - | no rep lost | no loss | pass |
| WR-4d synthetic suite precision / false reps / recall | 100 / 0 / 98.8 % | 100 / 0 / 98.8 % | 100 / 0 / ≥ 98.3 % | pass (see caveat) |
| WR-4e gap sweep (192 cases) | - | 24 cases lose 1 rep (gaps 0.1-0.6 s inside a rep) | report | reported |
| WR-4e occlusion sweep | - | unchanged | report | unchanged (joints hidden, person present: not a doubt) |
| WR-5 ROM peak of committed reps | - | identical on all 87 matched reps | identical | pass |
| WR-6 cost / landmarks / timing | - | +0.0001 ms per frame; no landmark change; decided on the rep's last frame | ≤ 0.01 ms | pass |

In the composites the check discarded exactly one rep, the one that included the other person (same-spot swap,
B set), and nothing else. In the real clips it saw doubt frames in all 65 clips (7,344 frames: tracking gaps and
guard doubts), but none inside a counted rep, so no count changed.

## Caveats (stated, not hidden)
- **It protects counted reps, not every frame.** The other person's frames still reach the tracker between reps
  (196); the live skeleton and live coaching can still follow them. It is a measurement safeguard, not a fix for H1.
- **Live feedback during a rep is already spoken** before the rep is judged. In the composites no fault fired on a
  wrong frame, but an app version would have to hold rep-specific feedback until commit, or accept that.
- **The synthetic suite never drops frames**, so WR-4d does not stress the check; the gap sweep does: a brief dropout
  of 0.1-0.6 s in the middle of a rep now discards that rep (24 of 192 cases). Whether that is acceptable for patients
  is a product decision; it never happened in the 65 real clips.
- **Composites only cover takeovers that pass through a tracking gap or a guard doubt.** A smooth takeover inside a
  single rep with no gap (the signal study shows takeovers are smooth) would not be caught; none occurred inside a
  rep in these composites. **Real two-person recordings are required** to measure this.

## Next step (owner's decision, per CRITERIA.md)
A tracker option `wholeRepIdentity`, off by default, with unit tests, then a phone check before any patient use.

## Built as a switched-off option (29 Dec 2026, owner: "Yes, build it off")
- Engine: `TrackerOptions.wholeRepIdentity` (`lib/motion-experimental/src/tracker.ts`), default off; frame flag
  `PoseFrame.identityDoubt` (`types.ts`). A rep that would count is recorded as uncertain ("patient not confirmed for
  the whole rep") if a frame was missing, re-acquired or doubted between its start and end. 7 unit tests
  (`test/whole-rep-identity.test.ts`).
- App: switch `wholeRepIdentity`, off for everyone including test accounts; test link `?camwr=1` / `?camwr=0`;
  `pose.ts` flags a delivered frame while the person guard is verifying or awaiting readiness.
- Same results as the bench version (`WR=2` replays the real option): composites wrong-person reps 1 → 0, nothing
  lost alone/background/reflection; real clips 28/36, error 24, 65/65 same count; gap sweep 24 cases, 24 reps.
- Switched off: 65 clips byte-identical; form, gap, occlusion sweeps, environment matrix and synthetic suite identical.
- Before any patient use: the owner's phone check (`?camwr=1`), then the owner's decision. Real two-person
  recordings are still needed to measure smooth takeovers inside a rep.
