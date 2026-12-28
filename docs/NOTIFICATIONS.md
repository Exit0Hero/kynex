# Notifications

State on 26 Dec 2026: the server side and the approved screens are built and tested on a computer with a stand-in push
service. **No real phone has received one yet.** Everything is off until `KYNEX_PUSH` is `on`:

| `KYNEX_PUSH` | Keys | What the patient sees |
|---|---|---|
| not `on` | any | No bell, no question, no offers, no settings row. Nothing is planned or sent |
| `on` | missing | The bell, list, settings and offers. No question, and phones stay silent |
| `on` | filled in | All of it, and phones ring |

## Settings (Replit Secrets; names only, never write the values here)

| Name | What it is |
|---|---|
| `KYNEX_PUSH` | The master switch. Only `on` sends anything |
| `KYNEX_PUSH_PUBLIC_KEY`, `KYNEX_PUSH_PRIVATE_KEY` | The pair of keys. Make them once with `node scripts/push-keys.mjs` in the Replit shell (it makes the key for the job too) |
| `KYNEX_PUSH_CONTACT` | `mailto:` or `https://` address where Google, Apple or Mozilla can reach the company |
| `KYNEX_NOTIFY_RUN_KEY` | Secret for the scheduled job, 32 characters or more |

## It needs waking up

The server looks once a minute for something to send, but only while it is awake. Replit Autoscale (what `.replit` uses
now) gives the app processing power only while it answers a request, so an 8 am reminder would go out only when somebody
opens Kynex. Chosen on 26 Dec 2026: **a small Scheduled project of its own on Replit** calls the app every 5 minutes.

- The job is in `replit-reminder-job/` (one file, nothing to install), and the head's steps, costs and "how to turn it
  off" are in its `README.md`. **It is not set up on Replit yet.** Its zip is made from `.replit`, `index.mjs` and `README.md`.
- It is a plain call, `POST https://<app>/api/notifications/run` with the header `x-kynex-run-key`. Any other timer
  (Google Cloud Scheduler, for example) can make the same call; nothing in the app changes.
- The answer: `on` (false while `KYNEX_PUSH` is not on), how many were `sent`, `skipped`, `waiting`, `failed`, `more` (the
  time was up, call again; a timer that does not look at it simply does the rest next time) and `problems` (a part of
  Kynex could not be read, the job then ends as failed).
- The other way, an always-on Reserved VM, starts at $15 a month and takes the app offline while changing over
  (docs.replit.com/billing/deployment-pricing and /features/publishing/deployment-types, read 26 Dec 2026).

## Many at once

`sender.ts` works in 4 lanes. Each takes 25 people with **one message each**, checks the rules, sends them together, then
takes the next 25. So at most 100 are on their way, and never two of the same person: whoever has a message on its way is
passed over by every lane and every server (the person's row is held while one is taken). That keeps "3 a day" and "1
offer a week" right. A run stops taking new groups after 40 seconds and says `more`. A message left behind by a server
that stopped is taken again after 5 minutes; a server that slept does not send what it took before.

If a server stops in the instant between a phone accepting a message and saving that, it goes a second time. The phone
then replaces the first one instead of showing two.

Measured on 26 Dec 2026 on a laptop, with the built-in test database and a stand-in push service, everyone due at 8 am:

| People | Push service answers in | Finding them | Sending |
|---|---|---|---|
| 1,000 | at once | 0.1 s | 1.5 s |
| 1,000 | 0.1 s | 0.1 s | 2.6 s |
| 1,000 | 0.5 s | 0.1 s | 6.5 s |
| 5,000 | 0.1 s | 0.4 s | 12 s |
| 20,000 | at once | 1.8 s | 35 s |

Replit will be slower: its database is reached over a network and its machine is smaller. Not measured there.

### To test before notifications are switched on for real patients

- [ ] **Two real servers sending at the same moment, on a real PostgreSQL. NOT CHECKED.** The test database has one
  connection: runs overlap, but their database steps take turns. Give two servers the same database, 1,000 people with
  five messages each, and start both together. Each person must get exactly 3, never two at the same moment.
  `KYNEX_TEST_DATABASE_URL` points `notifications-many.test.ts` at a real database; it must be an empty one with
  `throwaway` in its name, because the tests empty the queue.
- [ ] **A real phone receiving a message.** NOT CHECKED.

What makes one person's messages go one at a time: a server first holds the person's row, then, in the same transaction,
looks afresh and takes one message only if that person has none on its way. A second server passes over a person who is
held, and after that sees the message on its way. The next one is taken only when the first is saved as sent, so it is
counted. Tests show each part with one connection; the row's own `xmax` shows that the hold is really there.

Measure again: `KYNEX_MEASURE=1000 KYNEX_PUSH_DELAY=100 pnpm --filter @kynex/api-server exec tsx --test test/notifications-many.test.ts`.

## How it works

| File (`artifacts/api-server/src/notify/`) | Job |
|---|---|
| `templates.ts` | All words, English and Hinglish: `lock` for the phone, `list` for inside the app |
| `rules.ts` | When a message may go: switches, quiet hours, limits, session, safety, age. `decide()` is checked at the moment of sending |
| `planner.ts` | Finds what to say by reading plans, sessions, reviews, cheers and visits. Other parts of the app call nothing |
| `queue.ts` | The queue. `enqueue()` for one patient, `enqueueAll()` for many, `queueOffer()` for everyone with offers on |
| `sender.ts` | Sends what is due, many people at a time (see above) |
| `runner.ts` | One look at everything: find, then send. Once a minute while awake, and for the job |
| `web-push.ts` | Locks and signs a message with Node's own crypto (RFC 8291, 8292), and only calls real push services |

- Browser: `artifacts/web/public/push-sw.js` shows messages and opens the app. It has no `fetch` handler on purpose, so
  it can never serve an old version of the app. `artifacts/web/src/lib/push.ts` asks the phone's question.
- A finished session, a cancelled visit or a turned-off switch stops a message that was already waiting.
- Messages are for patients only for now, not family members or staff.

## Rules for new messages

1. `lock` words never hint at health, treatment, a physio, a clinic or a product, and carry no name. Android can show the
   title even when the content is hidden. A test checks this.
2. Anything that sells is in group `offers`, says so, and goes only to adults who turned Offers on.
3. Offers go to everyone with Offers on, or by city or language. **Never choose people for an offer by their condition,
   pain, answers or exercise results.** `queueOffer()` takes no such filter on purpose.
4. No offer for 7 days after extreme pain, a red flag or a safety stop, and nothing at all during a session.

## Using it from other parts

- Physio suggests a product: nothing to call, the planner reads `product_suggestions`.
- An offer: `queueOffer({ clinicId, kind: "service_offer", key: "offer:<id>", params: { title, titleHi }, link })`.

There is no screen yet for staff to write an offer (staff screens wait, D-106).

## The screens

- **The question** (`components/notify/AskReminders.tsx`) comes on Home after the first finished session, never in the
  sign-up and never on top of another pop-up. "Not now": once more after 7 days, then never. Only a yes brings the
  phone's own question. The server decides (`ask`: `none`, `first`, `finish`); `finish` means the patient said yes but
  this device is not saved yet, such as an iPhone now opened from its Home Screen icon.
- **iPhone and iPad** allow this only from the Home Screen icon, so in a browser tab the yes shows the three steps.
- **Bell and list**: `Bell.tsx`, `/notifications`. Opening the list marks all as read and clears the count on the icon.
- **Settings**: `/account/notifications`. Test accounts have "Send me a test" there.
- **Offers**: at the foot of Care only (`Offers.tsx`). The offers themselves are in `notify/offers.ts`; there is one,
  "Visit a centre near you". Showing it on Care sends nothing: **no offer is sent to a phone by itself.**
- `Keeper.tsx` saves the device again at each start and opens the right page when a notification is tapped.
- Age for offers: date of birth, or else the age given in the sign-up. Not known means no offers.

## App updates (approved 28 Dec 2026)

- **The points** of a version are one file in `artifacts/api-server/updates` (its `README.md` has the layout). Drafted in English
  and Hindi, read by the project head, then `"approved": true` and `node scripts/add-update.mjs <file>`. No approved file: no
  pop-up and no notification. `src/updates/files.ts` checks them; a test fails on a mistake.
- **The pop-up** "What is new in Kynex" (`lib/whats-new.ts`, `WhatsNewPopUp.tsx`) needs no settings and no job. Home only, once
  per person on all devices, at most 5 points, last in the line of pop-ups. If another question came first, it waits for the next
  opening. Nothing for the version someone signed up on. A page older than the server is loaded again once first.
- **The notification** `app_update`: queued only where `REPLIT_DEPLOYMENT` is `1` (the published app), 30 minutes after the version
  was first seen running, once per person and version, at most one a day, good for 48 hours. It has its own switch,
  `updates`, on to begin with. Skipped when the pop-up was read already.
- `app_updates` has one row per version, so restarts and a second server add nothing. Going back to an older version sends nothing.
- NOT CHECKED: `REPLIT_DEPLOYMENT` in the real published app, a real phone, two real servers on a real PostgreSQL.

## Centre visits, the shop and the family

- **A visit at a centre** is a row in `appointments` like any other, so it gets the same two reminders: 6 pm the evening
  before, and 2 hours before. A moved visit is announced at its new time, a cancelled one not at all.
- **The booking calendar is at `/visit`** (`BOOK_A_VISIT` in `notify/offers.ts`): the offer's "Choose a time" opens the
  calendar, and the reminders of centre visits open the booked visit, on the same page.
- **"Visit a centre near you"** shows only to someone who chose a centre and has no visit booked, never to someone who
  does everything at home.
- **A product the physio suggested** is announced from `product_suggestions`, only with Offers on, and opens the report it
  is in. Order and plan messages ("order placed", "plan ends soon") are not built.
- **A cheer** is announced only while that person still has access (`current()` in `family/links.ts`).

## Store apps

The store app shows the site inside a frame where web push is not expected to work (not stated in Capacitor's
documents: test it). It needs `@capacitor/push-notifications`, a Google Firebase project and Apple's push key.
`push_devices.channel` already has `ios` and `android`; sending to them is not built.
