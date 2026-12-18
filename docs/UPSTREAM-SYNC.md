# Upstream synchronisation record

Upstream is the original Kynex repository, Illuminidli/kynex (`upstream` remote). Our development branch is
`dev/kynex-integrated` on Exit0Hero/kynex (`origin`). The local clone's upstream push URL is disabled on purpose; we never
push to upstream.

## Latest incorporated upstream commit

| Date | Upstream `main` commit | Sync merge on `dev/kynex-integrated` |
|---|---|---|
| 12 Dec 2026 | `b8809e7d2b67f484a9072ad3f8804d9dc099039e` ("Voice: Fola clips for the camera position guidance, English and Hindi") | `d8d3cbb` |

Update this table at every sync. To see what upstream has that we don't:

```
git fetch upstream
git log --oneline dev/kynex-integrated..upstream/main
git cherry dev/kynex-integrated upstream/main
```

`git cherry` compares by patch identity, so our own camera work that upstream merged doesn't show up as new.

## Sync of 12 Dec 2026 (`9c28b54` + upstream `b8809e7` = `d8d3cbb`)

**Reviewed:** 24 upstream commits since the shared base `6e9415b`.
- 23 of them are new upstream work.
- The 24th, `b09c6bf`, is upstream's own merge of our earlier camera base (`6e9415b`, already in our branch), so it adds
  nothing new.

### Imported

- **Voice:**
  - Fola recorded voice for every line and every rep number, in English and Hindi (D-056, D-062).
  - The phone's built-in voice is removed: a line without a Fola clip is shown on screen but not spoken (D-074).
  - Richer rep commentary.
  - Fola clips for the exercise instructions and the camera position guidance.
- **Kynex AI:**
  - Voice navigation (D-084) with the approved voice screens.
  - Family-access changes always confirmed first.
  - The "Talk to Kynex" voice trial (D-061, D-065).
  - All three use short-lived passes from `POST /api/voice/token`; the Google key stays on the server.
- **Next look v3.2 (D-082):** the frame, Home, the Kynex AI button, the session screens, sign-up (welcome, introduction,
  one question at a time, finish pages), and Progress, Care, Kin and Account. `DESIGN.md` and `CLAUDE.md` came with these.
- **Video exercises:**
  - 15 exercises shown by video and counted by tapping (`lib/motion/src/video-exercises.ts`).
  - Their videos are in `public/exercise-videos/` and their pictures in `public/art/ex/`.
  - The library now has 40 exercises.
- **Session:** the rest countdown no longer sticks, and exercises start at 1 set with 10 s rest.
- **API:** `routes/voice.ts`, the library sync, the plan and session tweaks, and the CSP `connectSrc` for the live voice service.
- **Original engine `lib/motion/`:** upstream's changes (coach with `takeCount()`, exercise text and doses, `findExercise`,
  video exercises). After the sync, `lib/motion/` is identical to upstream `main`, so it is still the original reference
  engine.
- **Experimental engine:** upstream's text and dose edits to the exercise definitions, `coach.ts` (`takeCount()`) and
  `framing.ts`. The 288 replays are unchanged by them (see the verification table below).

### Already present

`b09c6bf` (our camera base). Defect E4, Defect A attempt 3 and the rest of our camera line were not in upstream, so
nothing of ours was imported twice.

### Reconciled (conflicts)

| File | Resolution |
|---|---|
| `components/ExerciseRun.tsx`, camera run | Our camera screen kept: start signal, prep card, set-up sheet with level, edge glow, FIX-06 fit, correction pop-up, rep-feedback count sync, clock-based rest timer, tracking-loss and view guidance. Ported from upstream: the Kynex AI voice actions (pause and carry on hold counting and the rest timer; skip rest; stop), the Kynex AI button (our controls move aside for it), the final lines playing out after a finished set, no rep beep while the voice is on, and the rep number said at once through `takeCount()`. The set's last number is still said once with the closing line (FIX-07). |
| same file, manual run | Upstream's version: video exercises in `VideoStage`, tap counting with Fola commentary, and pause by voice. |
| `pages/patient/SessionPlayer.tsx` | Upstream's new screens, with our section-19 exercise summary card and the "held on to something" question added to the Exercise complete page. |
| `lib/pose.ts` `drawPose` | Accepts both `fit` (ours) and `fill` (upstream). |
| `App.tsx` | Union of the imports (our lazy Movement Lab and saved look; upstream's Aura and assistant provider). |
| `.env.example` | Both blocks: the cognitive-care AI settings and the voice-trial settings. |
| `pnpm-lock.yaml` | Rebuilt from upstream's lockfile plus our dependencies. No existing package version changed. |
| `lib/voice-gate.test.ts` | See "Changed requirement" below. |
| `scripts/check-dist.mjs` (no Git conflict, but the build failed) | Our Phase 7 build check refused every video. Approved library videos (`exercise-videos/<name>.mp4`, one level deep) are now allowed; every other video is still refused. Tests cover both cases. |
| `routes/voice.ts` (no Git conflict; our fork policy) | Voice passes go only to staff and test patients. Real patients get 403. Tested. |

### Not ported, kept on upstream `main` only

- **Upstream's camera-screen restyle:**
  - the top "Place / Height / Level" bar;
  - the red/green edge fog and blurred side bands;
  - the photo guide in the corner;
  - the restyled rest bar;
  - the set-end commentary inside the camera run.

  These replace the remediation's set-up sheet, edge glow, fit chooser and FIX-07 closing lines rather than add to them.
  Bringing them in means redesigning the camera screen against DESIGN.md while keeping those safeguards; that is a design
  task for the owner, not a merge. Upstream's `CLAUDE.md` describes the camera screen in the next look, so on this
  branch the camera screen differs from DESIGN.md until that task is done.

### Changed requirement (voice timing, from upstream D-056)

Upstream moved rep numbers out of the speech queue in both engines. A number is now said at once, cutting short a tip
that is playing. Tips are no longer held for 6 s after a number. Our tests encoded the earlier behaviour. The table maps
each old test to what replaces it; the old tests are in `9c28b54:artifacts/web/src/lib/voice-gate.test.ts`.

| Old test (ours) | Now |
|---|---|
| D / FIX-07: 8 reps, 1.5-4 s apart, English and Hindi, each engine: every count once, in order, within 2.5 s, never overlapping | Upstream "count, <engine>, 8 reps": every number once, in order, within one frame (33 ms), never overlapping. Stricter timing; the Hindi variants are gone because the number timing does not depend on language. |
| D: a tip playing when a rep ends: the count waits, or is dropped if more than 2.5 s late | Upstream: the tip is cut short by the number. No number is dropped. |
| D / FIX-07: tips keep the 6 s gap after a count | Upstream: a tip offered while a number plays waits for the number to finish. The 6 s gap no longer follows a number. |

**Owner decision needed:** keep upstream's timing (more speech, sooner after a count), or restore the 6 s gap for tips
after a number.

### Remaining limitations

- **Lines without Fola clips are silent on the camera screen.** Because of D-074 they are shown but not spoken until
  someone records a clip. Our remediation lines found without clips (`unrecorded()` lists them at runtime):
  - "Good, you're in place. Start on the beep."
  - "Get ready: start on the beep"
  - "Put your foot down first. Then start on the beep."
  - "Relax first. Then start on the beep."
  - "Next set. Start on the beep."
  - "Your phone has moved. Stand it back up."
  - "Turn to face the phone." / "Turn side-on to the phone."
  - "That side is done. Now your left/right side."
  - Lines built from templates (for example "Set done. Rest N seconds.") were not checked.
- **The video exercises are AI-made drafts.** Upstream's `CLAUDE.md` says no physio has approved them.
- **Voice features need `GEMINI_API_KEY` on the server.** Without it they report "not set up".
- **Kynex AI voice navigation and cognitive-care AI are separate systems.**
  - The voice assistant's limits are prompt rules only: never diagnose; 112 for extreme pain.
  - Cognitive-care AI has a deterministic safety engine and stays behind `AI_CARE_ENABLED`.
  - Neither calls the other.
- **No physical phone test of the synchronised build yet.**

## 2026-12-19 selective sync (batch 1)

Reviewed upstream main `c5d1b29` against fork main `3e06fe5`. Imported the 10 starter demonstration pictures and English/Hindi videos, the 15 Hindi video variants, corresponding library media selection, Hindi translations for visits/PIN/permission screens and backup script. Media selection is based on `39f4687`, before upstream camera rules changed; the test for the unrelated open-testing starter-plan source was not imported. Upstream demonstration videos remain unreviewed drafts. Kept both motion engines, pose/skeleton, ExerciseRun, SessionPlayer, reporting, session storage, cognitive-care features, auth and applied migrations unchanged. Family/wake/questionnaire and other interdependent updates are deferred for separate review. This is a selective batch, not a full upstream merge.
