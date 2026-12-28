# Day 4 report: form assessment (28 Dec 2026)

## Question
Does a form check ever say "good form" when the fault is clearly there (a silent pass), or flag a fault that isn't
there, at any camera angle the exercise allows?

## What exists (SOURCE)
25 active exercises use 21 form checks. **Every limit is a draft; none is physio-approved.** Only one check (side lean)
knows when the camera angle makes it unreliable.

## Sweep (SYNTHETIC, rules frozen first: 2216ea1)
Faults injected at 0 to 3 times each check's limit, at every allowed camera angle, for the 8 pairs the generator can
make (4 judged; the generator's movements do not count reps for the other 4).
- **No check ever flagged a fault that wasn't there.**
- On a straight-on ideal skeleton every check behaves as written: silent at 0.8x the limit, flags at 1.5x.
- **One silent pass:** a squat at the edge of the allowed angle, with a side lean twice the limit, reported good form.
- Reported (not judged): the forward-lunge lean check misses a 1.5x lean on a camera turned to 35 deg; it has no
  angle safeguard.

## Fix attempts (both failed, item closed)
1. "Good form needs one unbroken look" (criteria 56e6978): failed.
2. Plus "a frame the camera can't judge pauses the fault timer" (criteria 29f3d2a): failed.
Both aimed at the wrong cause. Switch `formNeedsSight` stays off and is not in the app; with it off nothing changes
(both sweeps and all 65 clips identical).

## Real cause, found after the attempts: new defect D-FORM-2 (safety register H12)
When a front-on squat turns past 55 deg, the camera switches to its side-on squat mode, which deliberately skips the
knees-falling-in and side-lean checks. The rep report then lists those checks as neither faulted nor "not checked",
and the app still shows a form score (100 for a full rep). A patient or physio could be told form was fine when two
checks never ran. **Proposed fix (needs approval):** mark them "not checked" in side-on mode, so the form score shows
"-". Reporting only: counts, limits and cues unchanged.

## Checks
- `pnpm check`: pass. lib/motion 41/41; motion-experimental 1,268 pass + 1 skip; web 657 + 12 skip; api 230/230.
- Bench typecheck: pass. Bench test `form-sweep.test.ts`: 1/1.
- Switch off: form sweep, gap sweep and all 65 clips (counts and per-rep detail) identical to before today's change.

## Commits
2216ea1 sweep rules · 56e6978 fix criteria · 29f3d2a attempt 1 failed, attempt 2 criteria · d2af2b9 sweep, results, H12 · this report

## Not done today
- The planned "where each limit came from" field: every limit is draft, so a per-limit field adds no information
  until the physio reviews them; the inventory above records that.
- 13 checks cannot be tested with the generator; they need real recordings with physio-marked faults.

## WhatsApp summary
> Day 4 (form checks): Tested all form checks the simulator can produce, at every allowed camera angle. None ever
> warned about a fault that wasn't there. Found one safety gap: if a patient doing a squat turns more than about 55
> degrees, the app stops checking knees and side lean but still shows a form score as if they passed. Two fix attempts
> missed (wrong cause); the real cause is now found and the fix is ready, waiting for your OK. All form limits are
> still drafts awaiting physio review. Tomorrow: identity.
