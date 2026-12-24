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
