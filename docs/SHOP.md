# Shop, physio's suggestion, subscription (26 Dec 2026)

Approved by the project head on 26 Dec 2026 and built as drawn (`F:\Projects\Kynex\docs\design\shop\`). Products and
prices are placeholders and every payment is a test. The routes are not in `openapi.yaml` (like scan reports); the app
calls them from `artifacts/web/src/lib/shop/api.ts`.

## Screens

| Where | What |
|---|---|
| `/care/shop`, `/care/shop/p/:slug`, `/care/shop/basket` | the shop (last on Care), a product, the basket |
| `/care/shop/checkout`, `/care/shop/placed/:id` | address, check, placed |
| `/care/shop/orders`, `/care/shop/orders/:id` | my orders (also in Account once there is one) |
| the patient's session report | "Suggested by your physio", last, always optional |
| the physio's session page | "Suggest a product", beside "Mark as reviewed": the only clinic change |
| `/plan`, `/plan/choose`, `/plan/check`, `/plan/started` | what you get, choose, check, started |
| `/account/plan` | my plan, cancel, keep |

- **Offered once.** After the 12 questions, the safety check and the first picture, "Continue" opens `/plan?next=detailed`.
  "Not now" or a started plan both go on to the detailed assessment. Only for people with no centre near (`journeyOf`);
  centre patients see the picture page as before. Later it is in Account.
- **Nothing is locked while testing.** One switch, `everythingOpen()` in `src/shop/access.ts`, on while open testing is on.
  What closes without a plan is not decided; it is on the "Before launch" list.
- **Touch only.** On `/care/shop/checkout` and `/plan/check` Kynex closes its microphone and its button is not shown
  (`touchOnlyPage`). Cancelling by voice always asks for a yes (`data-needs-yes`).

| Route | Who | What |
|---|---|---|
| `GET /shop/products` | patient, staff | what can be bought |
| `GET /shop/basket`, `PUT /shop/basket/:slug {quantity}` | patient | 0 takes it out |
| `POST /shop/orders {address}` | patient | makes the order summary (`to_pay`); asking again replaces it |
| `POST /shop/orders/:id/pay {pretend?}` | patient | test pay: `paid` (default) or `refused` |
| `GET /shop/orders`, `GET /shop/orders/:id`, `POST /shop/orders/:id/cancel` | patient | my orders |
| `GET /shop/suggestions`, `POST /shop/suggestions/:id/not-now` | patient | the card in the report |
| `GET`/`POST /patients/:id/suggestions {product, note, sessionId}`, `DELETE .../:id` | own physio, admin | the one small step |
| `GET`/`POST /subscription {plan, pretend?}`, `POST /subscription/cancel`, `/keep`, `/offered` | patient | app-only patients; `offer` is true once |

## Rules in the code

- Products and plans are **samples**: `sample = true`, price empty. Only test accounts see them.
- An empty price makes the total empty. Nothing real can be charged for it.
- The only pay provider is `test` (`src/shop/pay.ts`). It works only while open testing is on; `KYNEX_TEST_PAY=off` turns it
  off sooner. Orders are numbered `TEST-…`, and the database refuses a test payment that took money.
- No plan is offered before the questions are finished, while a safety stop is open, or to a centre patient.
- The app never picks a product from a patient's answers, pain or sessions. Only their physio does.
- The physio is not told whether the patient bought it.
- Nothing in the app is locked by the subscription.
- A price that is not decided shows "Sample price", never a number.

## Before a real payment provider

1. `POST /shop/orders` replaces an unpaid order. With a real provider, keep any order whose payment has started.
2. `settleSubscription` returns false when a plan is already open. Real money taken then must be given back.
3. Cancelling an order needs a refund through the provider; it is refused for real orders now.
4. A renewal moves `paid_until` on. A plan bought in an app store is cancelled in that store, not here.
5. Staff steps for "sent" and "delivered" do not exist.

## Store rules (read on the official pages on 26 Dec 2026)

| | iPhone | Android |
|---|---|---|
| Goods (cushion, pillow) | must NOT use Apple's payment (3.1.3(e)) | must NOT use Google's payment |
| Subscription to the app, bought in the app | must use Apple's payment (3.1.1). Apple keeps 30% in a person's first year and 15% after, or 15% throughout in the Small Business Program | Google's payment, 15%. In India another payment may be offered beside it: 11% |
| Same plan also sold on our website | allowed if it is also sold in the app (3.1.3(b)); the iPhone app may not point to it in India (3.1.3) | the app may not point to it outside Google's programmes |
| Care by a licensed physio | a live one-to-one video visit may be paid another way (3.1.3(d)) | "regulated clinical services should not use Google Play's billing system" |

Sources: developer.apple.com/app-store/review/guidelines (updated 16 Oct 2026), /app-store/subscriptions, /app-store/small-business-program;
support.google.com/googleplay/android-developer/answer/9858738, 112622, 13306652, 10281818, 16954621.
