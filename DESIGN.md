# Kynex design

Approved by the project head (next look version 3.2, D-082; voice screens D-085) and made the design principle for every screen on 12 Dec 2026. **Every new or changed screen follows this file.** If a screen needs to break a rule here, ask first.

The approved drawing is outside this repo, at `F:\Projects\Kynex\docs\design\next-look\kynex-next-model.html`. In the app, the styles are the `nx-` classes and the `html[data-look="next"]` block in `artifacts/web/src/styles.css`; the shared parts are in `artifacts/web/src/components/next/`.

## The idea in one line

Calm, light and medical, led by a physio: a patient over 50 should understand each screen at a glance and reach what they need in the fewest taps.

## Principles

1. **One thing at a time.** One question per screen, one main button per screen.
2. **Cut before decorating.** Remove what is not needed, then style what is left. Little to read; one or two numbers on screen.
3. **Fewest taps.** Put steps on one screen when they belong together.
4. **Voice and touch, both.** Whatever can be said can also be tapped. Permissions, consent, PIN, phone and code fields are touch only.
5. **Pain and recovery first.** Keep the physio and care team visible. Say "therapy plan set by your QI Spine physio", never "workout".
6. **Never made up.** Show real data only. Where a feature does not exist yet, keep the drawn layout with an honest empty state.
7. **Alive through movement, not clutter.** The background drifts slowly and the voice button moves. Nothing else moves for decoration.
8. **Phone and computer are designed together.** Any layout change needs pictures of both, approved before code (D-055).

## Colours

| Use | Colour |
|---|---|
| Page | `#f6f8fc` |
| Text | `#1f3350` |
| Second text | `#566170` |
| Navy (voice button, selected choices, avatar) | `#28405d`, bubble `#335583` to `#1c2e49` |
| Orange (actions and highlights only) | `#f48020`; orange text on white `#b3540d` |
| Good / done | `#2f7d51`, green ticks `#4a9d6a` |
| Alert / stop | `#d64545` |
| Background lights | blue `#aecdfb`, lilac `#d2c4fa`, aqua `#aee2ea`, periwinkle `#c3d6ff` |
| Hairlines | `rgb(31 51 80 / 0.09)` |

- Orange is for buttons, the selected tab icon and small highlights. It is never a background wash.
- Never put orange or peach together with green in a background.
- The dark version is **not** approved.

## Type

- Plus Jakarta Sans.
- Page titles 34 px (40 on computer), regular weight. Screen questions 27 px (32). Card titles 17 px semibold. Body 15 to 16 px. Notes 13 px; nothing smaller than 11 px.
- Small section labels are uppercase, 12.5 px, spaced, in the second text colour.
- Account has a "Larger text" choice; new screens must still fit with it on.

## Surfaces and shapes

- **Glass cards** (`.card`, `.nx-g`): see-through white, blur behind, thin white edge, soft navy shadow, 26 to 30 px corners. They pick up the colour they scroll over and must stand clearly apart from the background.
- **Buttons:** pills. Main action solid orange, white text, at least 56 px tall. White on this orange (`#f48020`) is the project head's decision (28 Dec 2026): do not change the text colour or the orange, and do not raise it again as a contrast finding. Second action white with an orange outline. Third action a plain underlined line.
- **Round things:** avatars and icon circles. Touch targets at least 44 px.
- **Lists:** rows in one card, thin line between, icon in a soft circle, title with one short line under it, arrow if it opens something.
- **Pop-ups:** one card in the middle over a dimmed, blurred page. A question, one line of what it means, then Yes / No.

## Icons and pictures

- Line icons only (`NIco`). **No emojis and no faces** anywhere, including pain and "How did it feel?".
- Exercise pictures are the team's own thumbnails (`public/art/ex/`), not stick figures or stock fitness photos.
- The body picture for pain has front and back.
- No decorative video or moving figure on Home. A still picture is fine.

## Frame

- **Phone:** four tabs (Home, Progress, Care, Kin) in one pill at the bottom; only the selected tab shows its name. Learn is inside Care.
- **Computer:** the same four in a glass side rail, with Account at the foot. Content up to 980 px wide, two columns.
- **Home holds only:** the recovery plan week, today's session as one picture card, Talk to your physio, Report extreme pain, and the pain level.

## Kynex

- One fixed button, bottom right. **Completely still when it is not in use** (D-097). In use, each state has its own movement and colour: listening (green ring spreading), hearing you (grows with the patient's voice), understanding (a light running round it), speaking (orange glow, dots rippling), and a small word above it says the same. This runs **only there**; no second animated mark anywhere.
- What is said appears in a dark bubble that drops from the top. While they talk it is at most two lines, so the question under it stays in view; it pulls down to show the conversation.
- On Home it asks "How are you feeling today?" **aloud**. The page already greets the patient, so the greeting is never written a second time in a silent box.
- On the camera screen, a short line above the button instead.
- The microphone stays on until the patient closes it.
- Send (a note to the physio too), book, cancel, sign out and family access by voice need a yes.
- Not on sign-up pages where there is nothing to say (the basic details, where they live, the visit, the talk or tap choice), and not while lining up the phone.
- While the sign-up questions are being talked through, the page itself shows what was heard and the answers, so the bubble does not drop over the question. The "Listening" tag stays above the voice button, never over Next.
- **Fola is the only voice** (D-074). A line without a Fola clip stays silent, with its words on screen.

## Sign-up questions

- The first two screens are **About you**: "To begin, are you…" (Male, Female, Prefer not to say), then **age, height and weight** together on sliding scales.
- Gender and age are asked there, not on the profile step (clinic patients still check them on the profile step).
- The safety check (questions 2 and 3) and "The QI Spine way" were taken out on 29 Dec 2026. The safety check comes back with KYNEX_SAFETY_CHECK=on. The count and the bar always show the real number of questions. Where a safety answer would show, it says "Not asked", never "None" or "No".

## Before the camera

- One screen: pain, the four small things, the exercises, Start.
- The four small things (good light, wipe the lens, phone on the floor, face the phone) **light up one after another**, each with one line saying what to do.

## The exercise screen (12 Dec 2026)

- **The whole camera picture**, never zoomed or trimmed, with a soft blurred copy of it around it.
- **One bar on top** (stop, the phone level, sound). The level is a bubble with words saying which way to move the phone; on a device with no motion sensor it says whether the person is in view. Nothing in the middle of the screen.
- **Lining up:** thick foggy edge glow, amber until the person and phone are right, then green. The bar turns green when the phone is level.
- **Nothing drawn on the body** (no tracking lines or dots). When something goes wrong, **only that part turns reddish**, with a small card (picture, what is wrong, what to do). Counting carries on; no full-screen replay.
- **Counting:** the count in a circle under the bar. The edge glow pulses on all four sides together, like a heartbeat. **No running light round the edge.**
- **Rest:** a bar along the bottom counting down the time the physio set.
- **Video exercises** (tap counting): camera large, exercise video small; tapping swaps them. No lining-up step (D-092).
- After each exercise: "Exercise complete", reps counted, reps with correct form, streak, how it felt as plain words, what is next.

## Words

- Plain, short and kind. Say "physio", "therapy", "session".
- No mention of payment anywhere, with one exception (project head, 26 Dec 2026): the shop pages (`/care/shop`) and the plan pages (`/plan`, `/account/plan`). Everywhere else the rule stands: Care, Account, Home, reports and the exercises name the shop or the plan, never a price. While payments are tests, the yellow dashed test note stands beside every pay button; that style is used for nothing else.
- Pain is "No pain / Moderate / Extreme".
- Emergencies: "call 112".

## Screens that must stay

Every approved screen is listed in [artifacts/web/src/approved-screens.ts](artifacts/web/src/approved-screens.ts), with what is drawn but not built yet. `pnpm check` fails when one disappears. Removing or replacing a screen needs the project head's yes first.

## Not yet in this design

- Doctor and admin screens still wear the earlier look. Draw them, phone and computer, before changing them.
- Consent, profile and PIN pages are restyled but were never drawn.
- Dark version.
