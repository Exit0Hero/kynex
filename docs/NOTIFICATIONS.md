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
| `KYNEX_PUSH_PUBLIC_KEY`, `KYNEX_PUSH_PRIVATE_KEY` | The pair of keys. Make them once with `node scripts/push-keys.mjs` in the Replit shell |
| `KYNEX_PUSH_CONTACT` | `mailto:` or `https://` address where Google, Apple or Mozilla can reach the company |
| `KYNEX_NOTIFY_RUN_KEY` | Secret for the scheduled job, 32 characters or more |

## It needs waking up

The server looks once a minute for something to send, but only while it is awake. Replit Autoscale (what `.replit` uses
now) gives the app processing power only while it answers a request, so an 8 am reminder would go out only when somebody
opens Kynex. Two ways, prices read on Replit's own pages on 26 Dec 2026:

- **A small Scheduled project of its own (recommended).** A project can be published in one way only, so it is separate
  from the app. Every 5 minutes it calls `POST https://<app>/api/notifications/run` with the header `x-kynex-run-key`.
  $2.00 a month plus running time ($0.60 per million compute units), about $3 a month by our own estimate.
- **Move the app to an always-on Reserved VM.** From $15 a month (0.5 vCPU, 2 GB), $35 for 1 vCPU and 4 GB. Changing the
  type takes the app offline until it is published again and drops the saved address, custom domains and secrets.

Pages: docs.replit.com/billing/deployment-pricing and docs.replit.com/features/publishing/deployment-types.

## How it works

| File (`artifacts/api-server/src/notify/`) | Job |
|---|---|
| `templates.ts` | All words, English and Hinglish: `lock` for the phone, `list` for inside the app |
| `rules.ts` | When a message may go: switches, quiet hours, limits, session, safety, age. `decide()` is checked at the moment of sending |
| `planner.ts` | Finds what to say by reading plans, sessions, reviews, cheers and visits. Other parts of the app call nothing |
| `queue.ts` | The queue. `enqueue()` for one patient, `queueOffer()` for everyone with offers on |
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

## Centre visits, the shop and the family

- **A visit at a centre** is a row in `appointments` like any other, so it gets the same two reminders: 6 pm the evening
  before, and 2 hours before. A moved visit is announced at its new time, a cancelled one not at all.
- **The booking calendar has no screen yet.** When it lands, set `BOOK_A_VISIT` in `notify/offers.ts` to its page: the
  offer's "Choose a time" and the reminders of centre visits open it. Until then both open `/visits`.
- **"Visit a centre near you"** shows only to someone who chose a centre and has no visit booked, never to someone who
  does everything at home.
- **A product the physio suggested** is announced from `product_suggestions`, only with Offers on, and opens the report it
  is in. Order and plan messages ("order placed", "plan ends soon") are not built.
- **A cheer** is announced only while that person still has access (`current()` in `family/links.ts`).

## Store apps

The store app shows the site inside a frame where web push is not expected to work (not stated in Capacitor's
documents: test it). It needs `@capacitor/push-notifications`, a Google Firebase project and Apple's push key.
`push_devices.channel` already has `ios` and `android`; sending to them is not built.
