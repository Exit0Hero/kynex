# Whole-rep identity check, attempt 2 and implementation (29 Dec 2026)

Owner approval (29 Dec): implement behind an independent flag, off by default, on only for test accounts; treat each
rep as a measurement transaction. Criteria unchanged: `CRITERIA.md` (WR-1..WR-6).

## Why an attempt 2
The owner's scenario list asked for losses at the beginning of a rep. Attempt 1 checked from the rep's start
threshold (about 45° on a 90° squat), so a loss in the first ~40° of the way down was **not caught** (observed,
SIMULATED: frames at 0-40° counted). Attempt 2 starts the span where the movement left rest (`moveT`), which closes it:
only losses while still standing in the rest zone (0-15°) or after the rep has closed are outside the rep.

## Measurement transaction (implementation)
A movement failing the check is **discarded** by the engine: no rep, partial, unconfirmed or small record; no peak,
range, best range, quality, form score or secondary measure; fault counts and fault episodes that began during it are
rolled back. Only a `discarded` event (times, side, reason) and `SessionResult.discarded` remain. The app saves it as
a number in `capture.uncertainAttempts` and the patient summary ("could not confirm (not counted, not your fault)");
nothing of it reaches `reps`, `faultCounts`, `formEvents`, `capture.unconfirmed`, the clinician report or the PDF.
Partial movements are now discarded too (no "go a little further" for an unconfirmed person).

## Attempt 2 against the frozen rules (tracker option replayed as the app feeds it, `WR=2`)
| Rule | Today | Attempt 2 | Result |
|---|---|---|---|
| WR-1 wrong-person reps incl. same-spot swap (composites) | 1 | **0** | pass |
| WR-2 faults on wrong-person frames | 0 | 0 | pass |
| WR-3 wrong-person frames reaching the tracker | 196 | **196** | unchanged, as expected |
| WR-4a real clips exact / error | 28 / 24 | 28 / 24 | pass |
| WR-4b single-person clips with the same count | - | 63/63 | pass |
| WR-4c alone / background / reflection | - | no rep lost | pass |
| WR-4d synthetic suite | 100 / 0 / 98.8 % | identical | pass (not applicable: the suite drops no frames) |
| WR-4e gap sweep | - | 36 of 192 cases lose the interrupted rep (attempt 1: 24) | reported |
| WR-4e occlusion sweep | - | unchanged | reported |
| WR-5 angle of committed reps | - | identical on 87 matched reps | pass |
| WR-6 cost | - | +0.0004 ms per frame; no landmark change | pass |
Switched off: 65 clips, form, gap, occlusion sweeps, environment matrix and synthetic suite identical.

## Scenario regression (owner's list)
| Scenario | Evidence | Outcome |
|---|---|---|
| Brief mid-rep loss 0.1-0.6 s | SIMULATED unit test | discarded (the known cost) |
| Repeated interruptions | SIMULATED | only interrupted reps discarded; all clean reps count |
| Re-acquisition during a rep | SIMULATED | never counted; no measurement kept |
| Loss at beginning (20°), middle, end (20°) | SIMULATED | each discarded |
| Loss while standing before/after the rep | SIMULATED | not part of the rep (by design) |
| Wrong-person takeover | RECORDED composites + SIMULATED | discarded when the takeover passes a gap or guard doubt |
| Same-position swap | RECORDED composites (B set) | the one wrong rep discarded |
| **Smooth takeover, no gap, no doubt** | SIMULATED | **NOT caught: counted (observed limitation; H1 open)** |
| Session interruption and recovery (3 s) | SIMULATED | clean reps count again after re-acquisition |
| Exercise switching | SIMULATED | a doubt never carries to the next exercise |
| Long session (200 reps, 20 interrupted) | SIMULATED | 180 counted, 20 discarded, bounded memory |
| Saved result, summary, clinician report | UNIT (engine → saved fields → summary lines) | no measurement from a discarded movement |
| PDF report | SOURCE: built from the same saved fields | covered by the above; **not rendered and checked** |
| Live feedback during a rep (fault pop-ups, live progress) | SOURCE | still immediate; corrections, not claims of success |
| Holds (timed exercises) | - | **not covered** (reps only) |
| Real phone, real two people | - | **not tested** (protocol: `PHONE-PROTOCOL.md`) |

**Not a fix for patient identity:** 196 wrong-person frames still reach measurement in the composite benchmark, and a
smooth, undetected takeover inside one rep is counted. H1 stays open.
