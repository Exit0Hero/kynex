# Upstream synchronisation record

Upstream is the original Kynex repository, Illuminidli/kynex (`upstream` remote). Our development branch is
`dev/kynex-integrated` on Exit0Hero/kynex (`origin`). The local clone's upstream push URL is disabled on purpose; we never
push to upstream.

## Latest upstream review

| Date | Upstream `main` tip reviewed | Common ancestor | Upstream-only commits | Selected import |
|---|---|---|---:|---|
| 29-30 Dec 2026 (merge) | `b8f0624` | `b8809e7` | 136 | Real merge commit `420fcff` on `sync/upstream-2026-12-29`; see "Merge of 29-30 Dec 2026" below |
| 19 Dec 2026 (full sync) | `0759b10` | `b8809e7` | 56 | All compatible app, voice, assistant and UI changes; see "Full sync, 19 Dec 2026" below; branch `sync/full-upstream-2026-12-19` |
| 19 Dec 2026 | `c5d1b29341e0dc6b562764bcd09a1e5d744b982c` | `b8809e7d2b67f484a9072ad3f8804d9dc099039e` | 49 | `cc7a4ba` (Kin, adapted) and a limited Hindi-localization subset of `904d728`; pending review PR |

The cached `upstream/main` ref was last fetched at 2026-12-18 21:13 UTC. A recovery-time fetch returned HTTP 403 and
the GitHub API returned 404, so `c5d1b29` is the latest **confirmed cached** upstream tip, not a claim that no newer
upstream commit exists. Recheck once upstream read access is restored.

The destination and upstream repositories were both accessible with the authenticated `Exit0Hero` account. The starting
backup is `backup/pre-upstream-sync-2026-12-18` at `origin/dev/kynex-integrated`. That development ref is 101 commits
behind `origin/main`; the integration branch was advanced to `origin/main` so the fork's more recent independent camera
and application work is not lost. The integration branch is `sync/upstream-integration-2026-12-18`; it has not been merged
to either destination branch.

Update this table at every sync. To see what upstream has that we don't:

```
git fetch upstream
git log --oneline dev/kynex-integrated..upstream/main
git cherry dev/kynex-integrated upstream/main
```

`git cherry` compares by patch identity, so our own camera work that upstream merged doesn't show up as new.

### Recovery verification (18 Dec 2026)

- `pnpm codegen` completed; `pnpm check` passed (typecheck, package tests and production build).
- `pnpm bench:test` passed 7/7; `pnpm bench:typecheck` passed; `pnpm bench:synthetic` completed 2,160 sequences.
- `pnpm audit --audit-level high` passed; the report contains four moderate findings and no high-severity findings.
- The exact 288-replay identity comparison was not rerun: its documented private phone fixture
  (`D:/dev/kynex-fixtures/phone-2026-12-11/diag.json.gz`) is not present in this Codespace. No engine-specific source
  was changed by the Kin/family implementation; the inherited engine commits remain unchanged from `origin/main`.

## Sync review of 19 Dec 2026 (integration branch; PR pending)

### Imported selectively

- **Kin and family access (`cc7a4ba`):** imported the patient Kin page, family portal, mobile-code sign-in, and API routes,
  but replaced the upstream's four fixed named slots with patient-entered names, relationships, and mobile numbers.
  Nothing is seeded; access and all three sharing permissions start off. The server returns only explicitly permitted
  progress/reports and gates cheers on the messages permission. Family-role accounts are denied from unnamed/default
  routes and can use only explicitly family-authorized routes.
- **Hindi UI subset (`904d728`, with the selected strings from `sync/upstream-only-2026-12-19`):** localized Booking,
  patient Visits, the permission flow and App permissions page. Their existing layouts and staff-English behavior are
  unchanged. Other sign-in, profile, PIN, home-tour, ruler, camera, media and exercise changes from that work were not
  imported.
- **Database/API:** added the family API contract and generated clients/validators; added migration `0013_family_links.sql`
  and retained the existing camera migrations `0010` and `0011` and cognitive-care migration `0012`. The new migration
  creates only family tables, indexes and foreign keys, uses safe re-run guards, and does not recreate AI tables.
- **No motion-engine, camera or repetition-counting changes were imported.** The existing fork implementation is retained.
- The separate fork branch `sync/upstream-only-2026-12-19` (`926d5d0`) contains a media/backup batch from the same
  cached upstream review. It remains intact and is not merged into this Kin PR: its exercise assets and backup utility
  are outside this review's approved scope.

### Individually resolved conflicts

| Area | Resolution |
|---|---|
| `lib/db/src/schema/family.ts` | Removed fixed slots and fixed first names; family links represent only contacts the patient actually enters. |
| `artifacts/api-server/src/family/links.ts` and family routes | Removed demo seeding and fixed-slot assumptions; added dynamic creation, default-deny sharing, and permission-gated responses. Changing a linked mobile resets the identity, access, request and all sharing permissions. |
| Auth and role guards | Kept one-time-code sign-in for linked mobile numbers; family accounts are rejected by password sign-in and by default patient/staff route guards. `/auth/me` explicitly permits all signed-in roles. |
| API contract and generated code | Preserved the fork's AI endpoints and models; appended family paths/schemas and regenerated clients and validators. |
| Migration history | Discarded the upstream `0011_m6a_family.sql` numbering and fixed-slot migration. Kept fork migrations `0010_session_exercise_capture.sql`, `0011_camera_range_level.sql`, and `0012_ai_cognitive_care.sql`; generated the additive family migration as `0013`. The missing 0012 Drizzle snapshot initially made generation include AI DDL, so that duplicate DDL was removed from 0013 and the migration was made rerunnable. |
| Test accounts and setup | Removed upstream's 40 fake family accounts and demo-family seeding; tests create real family links through the API. Restored the existing 20-account baseline assertion. |
| Patient Kin UI | Removed the four fixed cards and added the approved real-contact flow. No family sample identities, photos or videos are imported. |
| Localization files | Added conditional Hindi strings without importing unrelated media, changes to onboarding or camera layout. |

### Complete upstream-only commit inventory

The following are all 49 commits from the common ancestor to upstream `main`. The two marked **partial** are the only
upstream changes selected for this integration; all other listed work remains deferred.

| Commit | Upstream change | Disposition |
|---|---|---|
| `b727c17` | Open test app for any mobile and add ten starter exercises | Deferred; open-testing and demo scope not approved. |
| `36bb3cd` | Split backup archives into Google Drive-sized parts | Deferred; unrelated backup tooling. |
| `e0bea20` | Mark upstream repository private in CLAUDE.md | Deferred; does not apply to the public fork. |
| `68688dd` | Improve voice assistant behavior on iPhone | Deferred; voice behavior and UX not in approved scope. |
| `a270f3e` | Record voice decisions in the guide sheet | Deferred; separate decision-log change. |
| `6160fee` | Add sign-up screens and redraw camera screen | Deferred; layout work not approved here. |
| `21f833e` | Rebuild approved screens and add a screen-list test | Deferred; unrelated approved-screen set. |
| `ca9e5ae` | Add a missing Fola voice cue and coverage test | Deferred; audio asset change. |
| `39f4687` | Add starter and Hindi exercise videos | Deferred; exercise media not approved. |
| `75692ff` | Change Hindi voice wording and add Fola clips | Deferred; voice/media work. |
| `2ebdffa` | Rebuild Hindi exercise videos | Deferred; exercise media not approved. |
| `3663c3b` | Correct Hindi camera-line grammar and add clips | Deferred; camera/voice work. |
| `6bf498e` | Remove the thank-you-page gift | Deferred; unrelated UI change. |
| `cbb4013` | Rename Kynex AI to Kynex in app text and voice instructions | Deferred; broader product copy change. |
| `ed93439` | Rename heading in DESIGN.md | Deferred; unrelated design-document change. |
| `af5ee9b` | Rename voice assistant in CLAUDE.md | Deferred; unrelated documentation change. |
| `88bbb30` | Align Hindi voice instructions with Hinglish rules | Deferred; voice/copy change. |
| `6135c38` | Change counting rules and tracked body-part requirements | Deferred; motion/counting behavior is protected. |
| `cc7a4ba` | Add Kin, family sign-in and family pages | **Partial:** imported as dynamic real contacts, without fixed slots or fake people. |
| `b51e459` | Strengthen camera person-lock behavior | Deferred; camera intelligence is protected. |
| `2b28e28` | Change squat, calf-raise and lunge experimental rules | Deferred; engine changes require separate evaluation and replay identity checks. |
| `f95fd2b` | Add an unwired phone keyword listener | Deferred; voice/listener scope not approved. |
| `9730554` | Remove the Talk to Kynex trial row | Deferred; unrelated account UI change. |
| `57227ac` | Improve single-leg balance hold tracking | Deferred; experimental engine change. |
| `b4601e7` | Add spoken confirmation for family access changes | Deferred; voice automation not approved. |
| `84c0da6` | Add a setting to wake Kynex by name | Deferred; voice/listener scope not approved. |
| `a68c841` | Enable wake-by-name across the app | Deferred; voice/listener scope not approved. |
| `42529b4` | Change rep thresholds and hold/count reset behavior | Deferred; motion/counting behavior is protected. |
| `47f1477` | Rebuild questionnaire from a new list and translate it | Deferred; onboarding content/layout not approved. |
| `b390f50` | Redraw camera screens and change rep/neck-turn summaries | Deferred; camera, tracking and counting changes are protected. |
| `3691104` | Add a nudge for movements near the counting threshold | Deferred; engine and exercise-screen behavior not approved. |
| `904d728` | Translate sign-in, profile, permissions, PIN, tour, visits and other UI | **Partial:** only Booking, patient Visits and permission screens were localized. |
| `664dd38` | Add camera-intelligence summaries | Deferred; camera intelligence is protected. |
| `6558e0d` | Change Hindi camera placement wording | Deferred; camera text/voice changes not approved. |
| `21bdd69` | Change Hindi camera framing wording | Deferred; camera text/voice changes not approved. |
| `c1cdddb` | Translate life goals/milestones and add family video placeholders | Deferred except no part of this commit; family videos/placeholders are excluded. |
| `f52375d` | Add Fola clips for kinder coach wording | Deferred; audio assets not approved. |
| `c80770b` | Match exercise-screen words to Fola clips | Deferred; camera/voice changes not approved. |
| `ffbe31f` | Add Hindi Fola clips for exercise lines | Deferred; audio assets not approved. |
| `0bd0d24` | Change both counters and exercise-line wording | Deferred; engine/counting changes are protected. |
| `e6c0931` | Add a coach line when the experimental engine cannot judge | Deferred; engine/coach behavior not approved. |
| `64ed80d` | Change correction-card titles | Deferred; exercise/form wording not approved. |
| `da4d62c` | Add call-physio option and alter onboarding questions | Deferred; unrelated care/onboarding scope. |
| `f02d053` | Move eleven exercises from tap counting to camera counting | Deferred; camera/counting changes are protected. |
| `2f7bb12` | Add near-miss Fola voice clips | Deferred; audio assets not approved. |
| `d1dac1d` | Change rep threshold and near-miss counting behavior | Deferred; motion/counting behavior is protected. |
| `33435c5` | Add near-miss exercise-screen wording | Deferred; exercise/camera UX not approved. |
| `2fe3ed7` | Tune wake-word detection and add voice tests | Deferred; listener/voice scope not approved. |
| `c5d1b29` | Add family video-message cheers and a fixed Rajesh identity | Deferred; video messaging and fixed identities are excluded. |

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

## Full sync, 19 Dec 2026 (`sync/full-upstream-2026-12-19`)

Upstream `main` tip reviewed: `0759b10` (fetched 19 Dec 2026). Common ancestor `b8809e7`; 56 upstream-only commits. Continued from checkpoint `fc57e69`. Selective, file-level import (no merge commit), so upstream history is not recorded as merged and excluded commits stay visible to the next review.

Method: each upstream-changed file was three-way merged against the closest upstream version our file was imported from (not only the common ancestor), then reviewed. Files touched only by upstream were taken; voice and media binaries were taken only where our copy was an unmodified older upstream version.

### Imported
- Opt-in "Hey Kynex" wake word (`lib/assistant/wake*`, `public/wake/`), Hindi questionnaire strings, echo guard (`lib/talk/echo.ts`, upstream `lib/talk/audio.ts`), QuickBook visit booking adapted to our appointment API, Call/Book/Message row and CallSheet on Care, welcome intro, commentary, labels, sounds, Hindi media and the 35 re-recorded Fola Hindi clips (`0759b10`).
- Upstream camera-screen and exercise-complete CSS (styles only; the camera screen itself is unchanged).
- Upstream tests that hold for this fork (assistant, cue-voice, level, clinic, commentary).

### Deliberately not imported
- **Open testing (`b727c17`, D-094): authentication bypass.** Any mobile number signed in with a fixed code by default (`KYNEX_OPEN_TESTING` on unless set to `off`), widened `isTestAccount`, starter-plan seeding, WelcomeBack screen and SignIn banner. Removed in full (server, web, spec, env example, tests).
- Optional date of birth and removal of the adult-only age gate (`6160fee`, server `me.ts`, profile page, spec): needs a product/clinical decision.
- Wake word on by default (17 Dec upstream decision): conflicts with the approved opt-in privacy policy. `setWake` is kept as an alias of `setWakeOn`; detection stays off until the device saves consent. `assistant/approved.test.ts` asserts opt-in.
- All motion-engine, camera, pose, skeleton, framing, rep-counting and session-report changes (`lib/motion`, `lib/motion-experimental`, `pose.ts`, `subject-continuity.ts`, `ExerciseRun.tsx`, `SessionPlayer.tsx`, `halves.ts`, the eleven exercises moved to the camera, `exercise-videos.ts`). Fork camera intelligence retained unchanged.
- Upstream fixed-person family (Kin) pages, cheer sample videos (`public/family-cheer/`) and migration `0011_m6a_family.sql` (numbering clash with our `0011`; superseded by our `0013_family_links.sql`).
- `approved-screens.ts` registry and test (describes upstream screens this fork intentionally differs from); Ruler rework.

### Voice clips kept for fork camera guidance
Upstream re-keyed 161 Hindi lines (D-100 Hinglish) and re-recorded 159 clips under the same ids. Our engine still speaks the earlier wording, so the earlier recordings were restored from `origin/main` as `public/voice/hi/fork.<id>.mp3` and mapped in `manifest.json`; the 2 English entries were re-mapped to unchanged clips.

### Verification (UNIT/SIMULATED tier only)
`pnpm check` passes (typecheck, tests, production build): lib/motion 41/41, lib/motion-experimental 1107/1107, artifacts/web 440 passed, 12 skipped, 0 failed of 452, api-server 219/219. `pnpm bench:typecheck` passes; `pnpm bench:test` 7/7. Protected paths (`lib/motion*`, migrations, `bench/`, pose, engine, subject continuity, ExerciseRun, SessionReport, voice.ts) are byte-identical to `origin/main` apart from the previously approved `0013_family_links` migration. Not verified on a phone. Independent verification and the per-commit reconciliation of all 56 commits: `docs/UPSTREAM-RECONCILIATION-2026-12-19.md`.


## Merge of 29-30 Dec 2026 (`sync/upstream-2026-12-29`)

A real merge commit this time (`420fcff`), so later syncs see what was already reviewed. Starting point: the accepted camera
sprint, backup branch `backup/camera-sprint-2026-12-29` and tag `camera-sprint-2026-12-29` (da03898). 445 conflict hunks in
91 files; each was resolved against the upstream version the file was last imported from (0759b10), not only the ancestor.

**Camera:** our engine, pipeline and camera screens are unchanged from the sprint. `lib/motion` stays at the sprint version (upstream's
moves 11 exercises onto the camera, which would switch on the inactive exercises), except the Hindi word fix. 22 newer upstream
camera changes are listed, not taken, in `docs/camera-evidence/2026-12-29_upstream-camera-overlap.md`. 13 tests are TODO for that
reason (12 approved upstream camera screens, 1 first-rep retry); they are the only pending tests.

**Imported:** 12-question sign-up (off unless `KYNEX_NEW_SIGNUP=twelve`), conversation sign-up, detailed 22-question assessment,
scan reports, 21 centres with search and centre-visit booking, shop with product suggestions and subscription (test pay provider
only, test accounts only, `KYNEX_TEST_PAY=off` hides it), notifications and What's New (nothing sent unless `KYNEX_PUSH=on` with
keys), the reminder job, Hinglish wording, the approved text sizes, new Fola clips (union manifest), wake-word fixes, Kin "see what
they see" (view only), mother/father relations, the Hindi word fix (`patient-words.test.ts`).

**Not imported (fork rules):** open testing (`open-testing.ts`, `starter.ts`, WelcomeBack, any number + 123456, wipe on restart,
starter plans), Hey Kynex on by default, fixed family slots, demo family, sample family photos and videos, sample cheer, family
migrations `0011_m6a` and `0014_m9a`. Auto-merged files that silently brought these back were reverted (sign-in codes, test
accounts, `me.ts`, `sessions.ts`, `setup.ts`, the notification planner).

**Migrations:** ours unchanged (0010-0014); upstream's renumbered 0015-0020 with later journal times; checked by upgrading a
da03898 database (15 → 21 applied) and re-applying; nothing dropped or rewritten; `appointments.clinician_id` may now be empty.

**Defaults kept for patients:** sign-up as before (12 questions opt-in), safety questions on (`KYNEX_SAFETY_CHECK`), Hey Kynex opt-in.
Taken from upstream and worth a look: centre booking with made-up free times is on (`KYNEX_SAMPLE_CENTRE_TIMES`, marked as test),
and the voice pause is 1000 ms (was 1800).

**Sign-up measurements (owner, 29 Dec 2026), fixed after the merge:** upstream's sliders started at age 40, 162 cm, 65 kg and saved
those if untouched. Now height and weight are only a number the patient set or an explicit "unknown"; age comes only from the
date of birth; date of birth and gender are asked once, on the profile, for every sign-up; nothing calculates from height or
weight. Existing fork records hold only typed values (the fork's earlier sign-up never pre-filled). Tests:
`api-server/test/body-measures.test.ts`, `web/src/lib/body-measures.test.ts`.
