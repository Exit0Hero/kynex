# Notifications

State on 26 Dec 2026: the server side and the browser's background file are built and tested. **No screen uses them
yet**: the pop-up, list, offers and settings are drawn and wait for the project head's approval. Nothing is sent to
any phone until the settings below are filled in.

## Settings (Replit Secrets; names only, never write the values here)

| Name | What it is |
|---|---|
| `KYNEX_PUSH` | The master switch. Only `on` sends anything |
| `KYNEX_PUSH_PUBLIC_KEY`, `KYNEX_PUSH_PRIVATE_KEY` | The pair of keys. Make them once with `node scripts/push-keys.mjs` in the Replit shell |
| `KYNEX_PUSH_CONTACT` | `mailto:` or `https://` address where Google, Apple or Mozilla can reach the company |
| `KYNEX_NOTIFY_RUN_KEY` | Secret for the scheduled job, 32 characters or more |

## It needs waking up

The server looks once a minute for something to send, but only while it is awake. Replit "autoscale" (what `.replit`
uses now) sleeps when nobody has the app open, so an 8 am reminder would go out only when somebody opens Kynex. Either:

- a scheduled job calls `POST /api/notifications/run` every 5 minutes with the header `x-kynex-run-key`; or
- the app moves to an always-on "reserved VM".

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

- Physio suggests a product: `enqueue({ kind: "product_suggested", key: "suggest:<id>", params: { product }, link })`.
- An offer: `queueOffer({ clinicId, kind: "service_offer", key: "offer:<id>", params: { title, titleHi }, link })`.

There is no screen yet for staff to write an offer (staff screens wait, D-106).

## When the screens are approved

Pop-up, list, settings and offers card; then call `turnOnPush()` from the tap, save the device with
`POST /me/notification-devices`, save it again at each start of the app, `turnOffPush()` on sign-out, and connect
`onNotificationOpened()`. Do not show the pop-up while `publicKey` is null. Clear the count on the app's icon when the list is opened.

## Store apps

The store app shows the site inside a frame where web push is not expected to work (not stated in Capacitor's
documents: test it). It needs `@capacitor/push-notifications`, a Google Firebase project and Apple's push key.
`push_devices.channel` already has `ios` and `android`; sending to them is not built.
