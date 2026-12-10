# Kynex – rules for every session

These are the project head's standing rules. They apply to all development, in this session and in every side session.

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

The full patient layout will be redone in this approach once management approves it. Colours are still open, so ask before choosing them.

## Other standing rules

- Plan, then mockups, then approval, then build. No code before approval.
- Keep screens uncluttered: little to read, with one or two numbers on screen.
- The repo is public. Keep `docs/research` (competitor material) and any `.env` or keys out of git.
- Log every decision and every build in the guide sheet `1SSWU0G0UbHdrydVPY1ty2gC8dOQQoZAK7QMa-peAiAw`, in the 'Decisions register' (next free D-number) and the 'Progress log' tabs.
- Deploy: push to `main`, then give the project head the Replit steps. In the shell, run `git fetch origin && git reset --hard origin/main && pnpm install`, then Run, then Republish.
- The patient app wears the next look, version 3.2 (approved 11 Dec 2026, D-082): near-white page, slow blue, lilac and aqua light, frosted glass cards, orange only on buttons, four tabs (Home, Progress, Care, Kin) and one Kynex AI button bottom right. Its styles are the `nx-` classes and the `html[data-look="next"]` block in `artifacts/web/src/styles.css`; its pieces are in `artifacts/web/src/components/next/`. Doctor and admin screens keep the earlier look. The dark version is not approved. The approved model is outside this repo, at `F:\Projects\Kynex\docs\design\next-look\kynex-next-model.html`.
- Built in the next look so far: the frame, Home, the Kynex AI button and bubble (requests by tap; hearing a spoken request is not connected), the session start screen, the camera screen's bar, edge glow, counter and rest bar, "Exercise complete" and "Session complete". Not yet rebuilt: the sign-up flow of the model (the older sign-up screens wear the new colours only), and Progress, Care, Kin and Account, which are restyled but keep their earlier layout.
- Fola is the only voice in the app (D-074, 10 Dec 2026). Never use the phone's or browser's built-in voice, not even as a stand-in. A line with no Fola clip stays silent, with its words on screen, until the clip is recorded.
- Write to the project head in plain, non-technical English.
