# Kynex – rules for every session

These are the project head's standing rules. They apply to all development, in this session and in every side session.

> **This fork (Exit0Hero/kynex) differs from the original repository in three places. Where a rule below conflicts with
> these, these win (added 19 Dec 2026, after PR #59):**
> 1. **No open testing.** The fixed-code sign-in for any mobile number (D-094, `auth/open-testing.ts`, `care/starter.ts`,
>    the WelcomeBack screen and the SignIn banner) was deliberately not imported: it is an authentication bypass. Never
>    add it here. Only the listed demo test numbers use the test code. See docs/UPSTREAM-SYNC.md.
> 2. **"Hey Kynex" is opt-in** (approved privacy policy): off until the device saves consent. Upstream turns it on for
>    everyone; `lib/assistant/approved.test.ts` here asserts opt-in.
> 3. **Branches, merges and deploys follow AGENTS.md**, not the "Deploy: push to `main`" and Replit steps below: work on a
>    feature branch, open a PR, and merge only with the owner's approval. The camera engine rules in AGENTS.md and
>    CAMERA_ROADMAP.md (frozen criteria, at most two attempts, `lib/motion/` untouched) also apply.

## How results reach the project head (28 Dec 2026, absolute rule)

The project head reads only the main chat, "Kynex Dev 1.0", and must never see the workings of any session there.

- **Nothing is reported until every session has finished its task.** One finished session is not a reason to report. Until then the main chat gives no progress, no partial results and no repeated questions.
- When all have finished, the main chat sends one report, in this shape and nothing else:
  - **Done list:** session name, then what is done, with the files themselves shown.
  - **Pending list:** session name, then what the project head has to check or decide, with the files themselves shown.
- A side session sends the main chat one short message when its whole task is finished, or when it is stuck and only the project head can answer. Everything else goes in its own notes file.

## Layout changes need mobile and PC mockups first (D-055, 5 Dec 2026)

Any change that alters a layout (what's on a screen, where it sits, its size, or how views swap or overlay) must come with mockups in **both the mobile layout and the PC layout**, by default and unasked.

- Show the mockups to the project head and wait for an explicit approval before writing code.
- Draw them side by side so mobile and PC can be compared. Where it helps, show before and after.
- After approval, build every screen size (phone, tablet, PC) in one pass, then push to `main`.

## Design approach: Jehremy's, made medical (D-057, 7 Dec 2026)

All UI/UX follows the design approach of the consultant, Jehremy. His prototype is at https://kynex-workout-prototype.vercel.app/#today. It must feel clearly medical and therapy-led, not like a gym or workout app:
- say "therapy plan set by your QI Spine physio", not "workout" or "routine";
- put pain and recovery first;
- keep the care team visible;
- use medical imagery, not fitness photos.

The patient layout has been redone in this approach and approved (D-082). Colours, type and layout are settled: follow [DESIGN.md](DESIGN.md). The dark version is not approved.

## Design principle for every screen (12 Dec 2026)

Read [DESIGN.md](DESIGN.md) before drawing or building any screen, and follow it.

## Other standing rules

- Plan, then mockups, then approval, then build. No code before approval.
- Keep screens uncluttered: little to read, with one or two numbers on screen.
- The repo is private (since 12 Dec 2026, D-095; it was public before, and copies made then, such as a fork, still are). Still keep `docs/research` (competitor material) and any `.env` or keys out of git.
- Log every decision and every build in the guide sheet `1SSWU0G0UbHdrydVPY1ty2gC8dOQQoZAK7QMa-peAiAw`, in the 'Decisions register' (next free D-number) and the 'Progress log' tabs.
- Deploy: push to `main`, then give the project head the Replit steps. In the shell, run `git fetch origin && git reset --hard origin/main && pnpm install`, then Run, then Republish.
- Backup (D-095): each time the project head says the app is published, run `node scripts/backup-code.mjs` and upload the numbered parts it makes to a new dated folder inside the Google Drive folder "Kynex Code Backups" (id `1WC7QqbMcKsApIvDshNFpy-ydhReS-dLm`), with a note on how to join them. The full zip and the history stay in `F:\Projects\kynex-backups`.
- The patient app wears the next look, version 3.2 (approved 11 Dec 2026, D-082): near-white page, slow blue, lilac and aqua light, frosted glass cards, orange only on buttons, four tabs (Home, Progress, Care, Kin) and one Kynex button bottom right. Its styles are the `nx-` classes and the `html[data-look="next"]` block in `artifacts/web/src/styles.css`; its pieces are in `artifacts/web/src/components/next/`. Doctor and admin screens keep the earlier look. The dark version is not approved. The approved model is outside this repo, at `F:\Projects\Kynex\docs\design\next-look\kynex-next-model.html`.
- Built in the next look (11 Dec 2026): the frame, Home, welcome and introduction pages, the questions one at a time with in-between pages, summary, reminder preview and "Preparing your Kynex", the session start screen, the camera screen, "Exercise complete" and "Session complete". Progress, Care, Kin and Account follow the model too (Kin shows honest empty lists until adding family exists). Video exercises use the exercise screen with the patient's camera large and the video small; tapping swaps them (`components/next/VideoStage.tsx`). Consent and profile are restyled but keep their earlier layout.
- Kynex voice assistant (`components/next/Assistant.tsx`, `lib/assistant/`): works for everyone who signs in while open testing is on (D-094); test accounts only once it is off, until Legal clears patient speech going to an AI service. Voice only presses what the screen offers; send / book / cancel / sign-out need a yes, and consent, PIN, phone and code fields are touch only. Keep new screens as real buttons and labelled inputs so voice can work them.
- iPhone and voice (D-097): an iPhone does not remove the app's own voice from the microphone, so the assistant used to answer itself. `lib/talk/echo.ts` closes the microphone while it speaks through the loudspeaker (open with earphones). Every microphone block must go through it. `lib/assistant/approved.test.ts` guards this and the approved voice behaviour: ask before changing what it checks.
- Exercise defaults, every exercise: 1 set of 10 with 10 seconds rest; timed holds are 10 seconds (D-094). The physio changes them per patient.
- **Open testing (D-094, test app only):** any mobile number signs in with 123456, gets a physio and the ten starter exercises (`artifacts/api-server/src/care/starter.ts`), sees every other exercise under the session, and is asked on return whether to go Home or restart (which wipes everything under that number). The switch is `artifacts/api-server/src/auth/open-testing.ts`. **Before real patients: set `KYNEX_OPEN_TESTING=off` and remove the code hints in `SignIn.tsx`**; with a fixed public code anyone can open any number's data.
- Every exercise is counted by the camera (D-129, 17 Dec 2026); tap counting is being removed. 11 of the 15 former video exercises moved to the camera on 18 Dec (`f02d053`, draft rules not yet checked on people). Only 4 are still counted by tapping until their videos are redone (D-157): diaphragmatic-breathing, pelvic-tilts-ball, hip-abduction-gluteus-medius and hip-abduction-gluteus-minimus (`getVideoExercise` in `lib/motion/src/video-exercises.ts`). Videos are in `artifacts/web/public/exercise-videos/`, pictures in `public/art/ex/`. Look an exercise up with `findExercise` where either kind can appear. The videos are AI-made drafts with Fola voice-overs; the physio found form faults and they are being redone.
- Fola is the only voice in the app (D-074, 10 Dec 2026). Never use the phone's or browser's built-in voice, not even as a stand-in. A line with no Fola clip stays silent, with its words on screen, until the clip is recorded.
- **Approved Fola sound (D-164/D-165/D-170, 19 Dec 2026):** every recorded English Fola clip must sound like the three takes the project head chose, E1, D2 and G2, in `F:\Projects\Kynex\docs\voice-navigation\voice-check-19-Dec-2026\` (`E1-coach-line-rerecorded-19-Dec-as-recorded-cant-see-shoulders.wav`, `D2-coach-line-rerecorded-19-Dec-as-recorded-a-little-close.wav`, `G2-coach-line-rerecorded-19-Dec-as-recorded-cant-see-feet.wav`). Every Hindi clip must sound like H0 (`H0-approved-early-december-fola-HINDI-reference.wav`, same folder); the 19 Dec Hindi re-recordings H1–H3 were not approved. The master reference is C, the approved 5 Dec sound: `F:\Projects\Kynex\docs\voice-compare\google\full-en-fola.wav` (Hindi: `full-hi-fola.wav`). Keep a take only if it matches as recorded: never slow down, speed up or pitch-shift a take to make it fit. If no take matches, the line keeps its last approved clip (or stays silent) until one does. Machine scores only shortlist takes; the project head's ear decides.
- Write to the project head in plain, non-technical English.
