# Plan: switching on leg identity for patients (24 Dec 2026)

The owner asked for a plan (24 Dec 2026, "Yes, plan it") after leg identity passed its frozen gate on development and
fresh phone data (`2026-12-24_skeleton-stability-criteria.md`, attempt 3 and fresh validation). Nothing below is done
until the owner approves each stage.

## What it is, in one line

A drawing-only fix: when the pose model briefly swaps which leg is "left" and which is "right", the skeleton keeps each
leg drawn on the right leg. Counting, measurements, form checks and saved results never see it (A8). If it cannot tell
the legs apart, it draws exactly what the model says, as today.

## Evidence it rests on, and its limits

| Shown | Not shown |
|---|---|
| Lunges: drawn swaps 41 → 8 (development) and 15 → 3 (fresh phone file) | Only one person, one phone (front camera), one indoor room |
| No change on any clean clip: 53 development clips, 9 fresh squat and calf-raise runs | Exercises other than lunge, squat and calf raise on a phone; low light; back camera |
| No added delay; counting and measurement untouched | Other body types, loose clothing, people using walking aids |

Because it changes only the drawing and falls back to the model's own labels whenever in doubt, the worst likely
failure is the same kind of wrong-leg drawing patients can see today. It cannot change a count, a measurement or a
saved report.

## Where the switch is

Every account already runs the one engine (U1). Patients get `EXPERIMENTAL_SWITCHES` in
`artifacts/web/src/lib/camera-switches.ts`; `displayLegIdentity` is `false` there. Turning it on is a one-line change to
`true`, plus the switch tests. Test accounts can still turn it off on a device with `?camlegs=0`.

## Stages

**Stage 1: on by default for test accounts only (this PR, after approval).**
- Default stays `false` for everyone in `EXPERIMENTAL_SWITCHES`. Add a test-account default so demo and clinic-demo
  accounts get it without a link. Real patients unchanged.
- Add leg identity's own counters (frames, exchanges, withheld, anchored, expired) to the camera diagnostics summary,
  so any test session with `?camdiag=1` shows how often it acted.
- Run `pnpm check`; confirm the 288-case replay identity is unchanged (drawing only).
- Exit: a few days of normal demo use with no reports of wrong-leg drawing it made worse, and at least one physiotherapist
  look at a lunge or step exercise on the test app.

**Stage 2: on for patients (needs the owner's approval to merge PR #60, then publish).**
- Set `displayLegIdentity: true` in `EXPERIMENTAL_SWITCHES`. This reaches patients only when PR #60 is merged into main and
  the app is published. Both steps need the owner's approval (AGENTS.md).
- Log the decision (next D-number) and the build in the guide sheet's Decisions register and Progress log.
- Update the activation matrix (`docs/CAMERA-RECONCILIATION-2026-12-19.md`) and the release note.

**Rollback (any time).** Set the switch back to `false` and publish. No data migration: nothing is stored differently.

## Decisions needed from the owner

1. Approve stage 1 (test accounts by default) now.
2. Who reviews it at stage 1 exit (owner, physiotherapist, or both).
3. Later: approval to merge PR #60 into main, which carries stage 2 and the other changes on this branch.

## Stage 1: done (24 Dec 2026, owner approval "I approve Stage 1")

**What changed (SOURCE).**
- `camera-switches.ts`: `TEST_ACCOUNT_DEFAULTS = { displayLegIdentity: true }`, applied only through
  `testAccountOverrides()`, which `engine.ts` uses for test accounts (`isTestAccount`: the listed demo and clinic-demo
  numbers). `EXPERIMENTAL_SWITCHES.displayLegIdentity` stays `false`, so real patients are unchanged.
- `?camlegs=0` now stores an explicit "off", so it still turns the default off on one device. `?camlegs=1` turns it on.
- New diagnostics event, `leg-identity-summary`, written once when a run stops. Fields: frames, jumps, anchored,
  withheld, expired, and drawnExchangedFrames.

**Red fault joints (SOURCE + UNIT).**
- The patient's skeleton draws both legs in the same colour. Only red fault joints and green focus joints are coloured.
- Green focus joints are the exercise's joints on both sides (`required("left") ∪ required("right")`), so an exchange
  cannot move them.
- Red joints come from the tracker, which measures the model's own points. On the live drawing they are mapped through
  `drawnJoint`. In the correction popup they are drawn on the tracker's own frames, which leg identity never touches.
- New unit tests: for every leg joint, with and without an exchange, the red joint is painted where the tracker's
  measured point physically is. Joints that are not leg joints are never remapped. The tracker's input frame is never
  changed.
- So leg identity cannot put a red mark on a different place from the one the tracker judged. Whether the tracker's
  point is on the right leg is a model-accuracy question, unchanged by this work.

**Counting, measurement, reports (INTEGRATION).**
- Setup: real built app, test account, fake camera playing the same recorded squat video, run twice: leg identity on
  (the new default) and forced off.
- Both runs: 7 of 10 counted, and every rep had the same classification and the same form result (knee-valgus).
- Depth matched to within 0.005: the browser's frame timing, not the drawing.
- Reports are built from these rep results, so they match.
- After Stop, the summary event appeared: 971 frames, 0 exchanges on this clean front-view clip.
- Full check: 41 + 1250 + 587 + 222 tests pass.

**Other people, rooms, lighting and camera angles (RECORDED VIDEO).**
- Clips: the 95 web clips of the drive library (Physitrack, physio channels, stock), covering many different people,
  indoor and outdoor rooms, daylight and studio light, front and side views, and 640p to 1080p. Bench:
  `display-bench.ts`, candidate frozen.
- **86 clips identical to the current drawing.** The other 9 (lunges and calf raises) had drawn swaps cut from 19 to 5.
  Every error measure moved by no more than 2 %, and lag was +0 ms on every clip.
- The largest error change was on dr-lunges-1, a clip with swaps: moving error p95 9.9 → 10.1 px.
- Many of these clips were used while developing earlier camera work. None was used to choose leg identity's settings,
  which were frozen on 24 Dec before this run.
- **Video check of the exchanges, by eye:**
  - dr-lunges-6 is a see-through animated figure, so near and far legs cannot be told apart. Not judgeable.
  - dr-lunges-13 (real person, outdoors, side view): the first exchange correctly undid a model swap at 6.93 s. But leg
    identity then **kept the exchange about 0.6 s too long** (7.0–7.67 s), after the model's labels were right again.
  - On the patient's screen this looks like a brief sweep of the legs, the same kind of glitch the model makes on its
    own. It cannot move a red joint (see above).
  - This is the first wrong hold seen on the development, fresh-phone or library checks. It goes on the stage 1
    review list.

**Not covered yet (needs people and phones, not code).**
- Other phones (only the iQOO Neo 9 so far) and the back camera.
- Live low light, and other patients on a real phone.
- The owner and a physiotherapist reviewing the visual results (agreed as the stage 1 exit).

Suggested review set:
- The private side-by-side `data/diag-2026-12-24-fresh/lunge-fresh-exchanges-side-by-side.mp4`.
- A lunge, a step and a calf raise recorded on the test app by each reviewer, with `?camdiag=1`, so the summary counts
  come with the video.
