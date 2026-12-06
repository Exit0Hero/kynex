# Kynex movement intelligence: camera roadmap

Goal: TrueMotion-equivalent movement intelligence inside Kynex, by independent engineering, ending in validated performance.
`lib/motion` (original engine) is the reference baseline and is not changed; changes go to `lib/motion-experimental`, one per
commit, behind the test-account engine switch. A task is complete only when its acceptance criteria are met by evidence.
Evidence is labelled SIMULATED, RECORDED VIDEO or PHYSICAL (a real phone). No clinical accuracy claim without clinical evidence.

| Phase | Scope | Status |
|---|---|---|
| 1 | Engineering foundation: trusted HTTPS, session navigation, camera start, complete session on a phone | **complete** (6 Dec 2026, all criteria met with evidence) |
| 2 | Reliable pose tracking | **next**: acceptance criteria to be agreed before any change |
| 3 | Accurate exercise recognition and rep counting | not started |
| 4 | Advanced biomechanics | not started |
| 5 | TrueMotion-equivalent coaching | not started |
| 6 | Clinical and commercial validation | not started |

## Phase 1 acceptance criteria and status

| ID | Criterion | Status | Evidence |
|---|---|---|---|
| 1.1 | On the phone, Chrome reports the Kynex origin as `secure` with no certificate warning, without exposing the app beyond the local network | **met** (PHYSICAL) | [E2](docs/camera-evidence/2026-12-06_phase1.md#e2-trusted-https-on-the-phone-physical-after-installing-the-local-ca) |
| 1.2 | Compiled frontend served (no Vite dev modules); MediaPipe JS, WASM and model load with HTTP 200 through the phone URL | **met** (desktop check through the phone URL; PHYSICAL session E3 ran inference) | PR #11; E3 |
| 1.3 | A test patient with a clinician-assigned plan sees "Start session" on Today and reaches the camera screen | **met** (PHYSICAL) | E3, E4 |
| 1.4 | Camera starts on the phone and tracks: `isSecureContext` true, `getUserMedia` available, permission granted, pose inference running, repeated starts work | **met** (PHYSICAL): API and permission E1; camera-mode tracking in two separate phone sessions, 95% visibility, no dropout E3, E6. Owner's visual confirmation of the drawn skeleton not recorded | E1, E3, E6 |
| 1.5 | A full session on the phone: check-in, camera reps, feedback, finish, report saved | **met** (PHYSICAL) | E6 |
| 1.6 | The same on the experimental engine, shown by the report's engine record | **met** (PHYSICAL): report 557eba0f records `engine: experimental`, 15 full + 1 partial, completed | [E8](docs/camera-evidence/2026-12-06_phase1.md#e8-experimental-engine-on-the-phone-shown-by-the-reports-own-record-physical) |
| 1.7 | Test accounts can repeat a completed session ("Do an extra session") | **met** (PHYSICAL) | E6 |
| 1.8 | Each new result records engine (original / experimental), engine version, app build, mode, prescribed and done reps (full / partial), out-of-view episodes, camera fallback and completion status; old results stay null; existing reports keep working | **met**: API tests, RECORDED VIDEO (both engines, skip), PHYSICAL (E8, incl. 3 out-of-view episodes). Camera-failure fallback tested by API only | E7, E8 |

## Phase 1 limitations carried forward
- Camera-failure fallback (switch to tapping) is verified by API test only; no real camera failure has occurred in the app.
- The owner's visual confirmation of the drawn skeleton on the phone is not recorded as evidence.
- Only one phone model (Android 10, I2304) tested.

## Known problems recorded for later phases
- Front-view squat: the original engine often never completes a rep when a straight knee reads below 168 deg
  (recorded video: 0/15). Change c08cb7c is in `lib/motion-experimental` (regression replay 80/88 vs 57/88, dev data only).
- Phone sessions: E3 6 of 21 reps "not complete" at 80 to 97% depth with 2 side-lean flags; E6 1 of 16 at 80%. Not reviewed against video.
- Oblique-camera side-lean false cues: change 6f80fdf held back (misses one real side-bend fault).
- Drawn skeleton lags or sits off the body during fast movement (recorded video).
