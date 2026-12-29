import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";

// The shop, the physio's product suggestion and the subscription (26 Dec 2026): no money can be taken, nothing is
// anybody else's to see, buying never touches the therapy plan, and nobody is asked to pay before the safety questions.
delete process.env.DATABASE_URL;
// This fork has no open testing (CLAUDE.md): samples and the test payment are for the ready-made demo test accounts
// only, so the patients here are those numbers. The two numbers below are ordinary patients (fixed code only).
process.env.TEST_MOBILE_NUMBERS = "+919811300508,+919811300509";
delete process.env.KYNEX_TEST_PAY;
delete process.env.SMS_PROVIDER;
process.env.LOCAL_DB_DIR = "memory://";
process.env.DEMO_PASSWORD = "test-password-123";
process.env.SIGN_IN_LIMIT = "1000";

const { createApp } = await import("../src/app.ts");
const { prepareDatabase } = await import("../src/setup.ts");
const { getDb, schema } = await import("@kynex/db");
const { clock } = await import("../src/care/time.ts");
const { sumOf } = await import("../src/shop/catalogue.ts");
const { mustFit, testProvider } = await import("../src/shop/pay.ts");
const { readAddress } = await import("../src/routes/shop.ts");
const { addMonths } = await import("../src/routes/subscription.ts");
const { eq } = await import("drizzle-orm");

let base = "";
let close: () => void = () => {};
before(async () => {
  await prepareDatabase();
  const server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => server.close();
});
after(() => close());

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;
async function call(method: string, path: string, cookie?: string, body?: unknown): Promise<{ status: number; json: Json }> {
  const res = await fetch(`${base}/api${path}`, {
    method,
    headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const cookieOf = (res: Response) => (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
const post = (path: string, body: unknown) => fetch(`${base}/api${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
async function patient(mobile: string) {
  await post("/auth/code", { mobile });
  const cookie = cookieOf(await post("/auth/code/verify", { mobile, code: "123456" }));
  assert.ok(cookie, "the patient signs in");
  const { db } = await getDb();
  const [me] = await db.select().from(schema.users).where(eq(schema.users.mobile, mobile));
  return { cookie, id: me!.id, clinicId: me!.clinicId };
}
const doctor = async () => cookieOf(await post("/auth/sign-in", { email: "clinician1@kynex.test", password: "test-password-123" }));
const finishQuestions = async (id: string) => (await getDb()).db.update(schema.users).set({ questionnaireDoneAt: new Date() }).where(eq(schema.users.id, id));
const paymentsOf = async (id: string) => (await getDb()).db.select().from(schema.payments).where(eq(schema.payments.userId, id));
const ADDRESS = { name: "Asha Verma", mobile: "+91 98113 00000", line1: "12 Sample Road", line2: "", city: "Nagpur", state: "Maharashtra", pincode: "440001" };

describe("products and basket", () => {
  test("every product is a marked sample with no price", async () => {
    const me = await patient("+919999900001");
    const { json } = await call("GET", "/shop/products", me.cookie);
    assert.deepEqual(json.products.map((p: Json) => p.slug), ["lower-back-cushion", "neck-pillow", "resistance-bands", "foam-pad"]);
    for (const p of json.products) {
      assert.equal(p.sample, true);
      assert.equal(p.pricePaise, null);
      assert.ok(p.name.hi && p.line.hi, "in Hindi too");
      assert.doesNotMatch(p.line.en, /pain|heal|cure|relie|recover|improve|prevent/i, "no medical promise");
    }
  });

  test("a sum with an undecided price is undecided, never a wrong number", () => {
    assert.equal(sumOf([{ pricePaise: 10000, quantity: 2 }, { pricePaise: 550, quantity: 1 }]), 20550);
    assert.equal(sumOf([{ pricePaise: 10000, quantity: 2 }, { pricePaise: null, quantity: 1 }]), null);
    assert.equal(sumOf([]), 0);
  });

  test("things go in, change and come out", async () => {
    const me = await patient("+919999900002");
    await call("PUT", "/shop/basket/neck-pillow", me.cookie, { quantity: 1 });
    const two = await call("PUT", "/shop/basket/neck-pillow", me.cookie, { quantity: 2 });
    assert.deepEqual([two.json.count, two.json.lines.length, two.json.totalPaise], [2, 1, null]);
    assert.match(two.json.notice.en, /No money is taken/);
    assert.equal((await call("PUT", "/shop/basket/neck-pillow", me.cookie, { quantity: 0 })).json.count, 0);
    for (const quantity of [-1, 11, 1.5, "2", null]) assert.equal((await call("PUT", "/shop/basket/neck-pillow", me.cookie, { quantity })).status, 400);
    assert.equal((await call("PUT", "/shop/basket/no-such-thing", me.cookie, { quantity: 1 })).status, 404);
  });

  test("the address says which line to fix", () => {
    const bad = (change: object) => (readAddress({ ...ADDRESS, ...change }) as { field?: string }).field;
    assert.equal(bad({}), undefined);
    assert.equal(bad({ name: " " }), "name");
    assert.equal(bad({ mobile: "12345" }), "mobile");
    assert.equal(bad({ pincode: "0440001" }), "pincode");
    assert.equal(bad({ pincode: 440001 }), "pincode");
    assert.equal(bad({ line1: "" }), "line1");
    assert.equal(bad({ city: "x".repeat(61) }), "city");
    assert.equal(bad({ state: undefined }), "state");
    assert.equal((readAddress(undefined) as { field?: string }).field, "name");
    assert.equal((readAddress({ ...ADDRESS, mobile: "098113 00000" }) as { address: { mobile: string } }).address.mobile, "9811300000");
  });
});

describe("orders", () => {
  test("basket, address, summary, test payment, placed: marked as a test, no money taken", async () => {
    const me = await patient("+919999900003");
    assert.equal((await call("POST", "/shop/orders", me.cookie, { address: ADDRESS })).status, 409, "an empty basket");
    await call("PUT", "/shop/basket/lower-back-cushion", me.cookie, { quantity: 1 });
    assert.equal((await call("POST", "/shop/orders", me.cookie, { address: { ...ADDRESS, pincode: "1" } })).json.field, "pincode");
    const made = await call("POST", "/shop/orders", me.cookie, { address: ADDRESS });
    assert.equal(made.status, 201);
    const { order } = made.json;
    assert.match(order.number, /^TEST-[2-9A-Z]{6}$/);
    assert.deepEqual([order.status, order.test, order.totalPaise], ["to_pay", true, null]);
    assert.deepEqual((await call("GET", "/shop/orders", me.cookie)).json.orders, [], "not an order until it is paid");

    const no = await call("POST", `/shop/orders/${order.id}/pay`, me.cookie, { pretend: "refused" });
    assert.equal(no.status, 402);
    assert.equal((await call("GET", "/shop/basket", me.cookie)).json.count, 1, "the basket is kept");

    const paid = await call("POST", `/shop/orders/${order.id}/pay`, me.cookie, {});
    assert.equal(paid.json.order.status, "placed");
    assert.match(paid.json.order.notice.en, /No money is taken/);
    const again = await call("POST", `/shop/orders/${order.id}/pay`, me.cookie, {});
    assert.equal(again.status, 200);
    const rows = await paymentsOf(me.id);
    assert.deepEqual(rows.map((p) => [p.provider, p.test, p.outcome, p.takenPaise]).sort(), [["test", true, "paid", 0], ["test", true, "refused", 0]]);

    const basket = (await call("GET", "/shop/basket", me.cookie)).json;
    assert.equal(basket.count, 0);
    assert.equal(basket.lastAddress.pincode, "440001", "the address is offered next time");
    assert.equal((await call("GET", "/shop/orders", me.cookie)).json.orders.length, 1);
    assert.equal((await call("POST", `/shop/orders/${order.id}/cancel`, me.cookie)).json.order.status, "cancelled");
  });

  test("two taps make one order and one payment", async () => {
    const me = await patient("+919999900011");
    await call("PUT", "/shop/basket/foam-pad", me.cookie, { quantity: 1 });
    await Promise.all([1, 2, 3].map(() => call("POST", "/shop/orders", me.cookie, { address: ADDRESS })));
    const { db } = await getDb();
    const waiting = await db.select().from(schema.orders).where(eq(schema.orders.userId, me.id));
    assert.equal(waiting.length, 1);
    await Promise.all([1, 2, 3].map(() => call("POST", `/shop/orders/${waiting[0]!.id}/pay`, me.cookie, {})));
    assert.equal((await paymentsOf(me.id)).length, 1);
  });

  test("nobody else can see, pay or cancel an order", async () => {
    const me = await patient("+919999900012");
    const other = await patient("+919999900013");
    await call("PUT", "/shop/basket/foam-pad", me.cookie, { quantity: 1 });
    const { id } = (await call("POST", "/shop/orders", me.cookie, { address: ADDRESS })).json.order;
    assert.equal((await call("GET", `/shop/orders/${id}`, other.cookie)).status, 404);
    assert.equal((await call("POST", `/shop/orders/${id}/pay`, other.cookie, {})).status, 404);
    assert.equal((await call("POST", `/shop/orders/${id}/cancel`, other.cookie)).status, 404);
    assert.equal((await call("GET", `/shop/orders/${id}`)).status, 401);
    assert.equal((await call("GET", `/shop/orders/${id}`, await doctor())).status, 403);
    assert.equal((await call("GET", "/shop/orders/not-an-id", me.cookie)).status, 404);
  });
});

describe("paying can never be mistaken for a real charge", () => {
  test("switched off, nothing can be ordered or subscribed", async () => {
    const me = await patient("+919999900014");
    await finishQuestions(me.id);
    await call("PUT", "/shop/basket/foam-pad", me.cookie, { quantity: 1 });
    process.env.KYNEX_TEST_PAY = "off";
    try {
      assert.equal((await call("POST", "/shop/orders", me.cookie, { address: ADDRESS })).status, 503);
      assert.equal((await call("POST", "/subscription", me.cookie, { plan: "every-month" })).status, 503);
      const basket = (await call("GET", "/shop/basket", me.cookie)).json;
      assert.deepEqual([basket.canOrder, basket.notice], [false, null]);
    } finally {
      delete process.env.KYNEX_TEST_PAY;
    }
  });

  test("a patient who is not a ready-made test account sees no samples and cannot use the test payment", async () => {
    const me = await patient("+919811300508");
    await finishQuestions(me.id);
    assert.deepEqual((await call("GET", "/shop/products", me.cookie)).json.products, []);
    assert.equal((await call("PUT", "/shop/basket/foam-pad", me.cookie, { quantity: 1 })).status, 404);
    assert.equal((await call("POST", "/shop/orders", me.cookie, { address: ADDRESS })).status, 503);
    const sub = (await call("GET", "/subscription", me.cookie)).json;
    assert.deepEqual([sub.plans, sub.canBuy], [[], false]);
  });

  test("the database refuses a test payment that took money, and test and real never mix", async () => {
    const me = await patient("+919811300509");
    const { db } = await getDb();
    const row = { clinicId: me.clinicId, userId: me.id, reference: "x", outcome: "paid" };
    await assert.rejects(db.insert(schema.payments).values({ ...row, provider: "test", test: true, takenPaise: 100 }));
    await assert.rejects(db.insert(schema.payments).values({ ...row, provider: "test", test: false, takenPaise: 100 }));
    await assert.rejects(db.insert(schema.payments).values({ ...row, provider: "someone", test: true, takenPaise: 0 }));
    const real = { name: "someone", test: false, pay: testProvider.pay };
    const took = (takenPaise: number) => ({ outcome: "paid" as const, reference: "r", takenPaise });
    assert.throws(() => mustFit(testProvider, took(0), { test: false, pricePaise: 100 }));
    assert.throws(() => mustFit(real, took(100), { test: true, pricePaise: 100 }));
    assert.throws(() => mustFit(real, took(99), { test: false, pricePaise: 100 }));
    assert.throws(() => mustFit(real, took(0), { test: false, pricePaise: null }));
    assert.doesNotThrow(() => mustFit(real, took(100), { test: false, pricePaise: 100 }));
  });
});

describe("suggested by your physio", () => {
  test("the physio adds it, the patient sees it in the report, buys it on its own, and the plan does not change", async () => {
    const me = await patient("+919999900015");
    const other = await patient("+919999900016");
    const doc = await doctor();
    // The demo patients have no plan of their own (upstream's open testing gave everyone starter exercises).
    assert.equal((await call("PUT", `/patients/${me.id}/plan`, doc, { startDate: "2026-12-20", endDate: null, note: "", items: [{ exerciseSlug: "glute-bridge", sets: 1, reps: 10, holdSeconds: null, restSeconds: 10, weekdays: [0, 1, 2, 3, 4, 5, 6], timesPerDay: 1, side: "both", note: "" }] })).status, 200);
    const { db } = await getDb();
    const [session] = await db.insert(schema.sessions).values({ clinicId: me.clinicId, patientId: me.id, day: "2026-12-26" } as typeof schema.sessions.$inferInsert).returning();
    const planBefore = (await call("GET", `/patients/${me.id}/plan`, doc)).json;
    assert.ok(planBefore.plan, "the patient has a plan");

    const at = `/patients/${me.id}/suggestions`;
    assert.equal((await call("POST", at, doc, { product: "no-such-thing" })).status, 400);
    assert.equal((await call("POST", at, doc, { product: "foam-pad", note: "x".repeat(201) })).status, 400);
    assert.equal((await call("POST", `/patients/${other.id}/suggestions`, doc, { product: "foam-pad", sessionId: session!.id })).status, 400, "someone else's report");
    assert.equal((await call("POST", at, me.cookie, { product: "foam-pad" })).status, 403, "only the physio");
    assert.equal((await call("POST", at, doc, { product: "lower-back-cushion", note: "For your office chair.", sessionId: session!.id })).status, 201);
    assert.equal((await call("POST", at, doc, { product: "lower-back-cushion" })).status, 409, "not twice");

    const see = async () => (await call("GET", "/shop/suggestions", me.cookie)).json.suggestions;
    const [s] = await see();
    assert.deepEqual([s.product.slug, s.note, s.sessionId, s.state], ["lower-back-cushion", "For your office chair.", session!.id, "open"]);
    assert.deepEqual((await call("GET", "/shop/suggestions", other.cookie)).json.suggestions, []);
    assert.equal((await call("GET", "/shop/basket", me.cookie)).json.count, 0, "nothing goes into the basket by itself");

    assert.equal((await call("POST", `/shop/suggestions/${s.id}/not-now`, other.cookie)).status, 404);
    assert.equal((await call("POST", `/shop/suggestions/${s.id}/not-now`, me.cookie)).status, 200);
    assert.equal((await see())[0].state, "not_now");

    await call("PUT", "/shop/basket/lower-back-cushion", me.cookie, { quantity: 1 });
    const { id } = (await call("POST", "/shop/orders", me.cookie, { address: ADDRESS })).json.order;
    await call("POST", `/shop/orders/${id}/pay`, me.cookie, {});
    assert.equal((await see())[0].state, "ordered");
    assert.deepEqual((await call("GET", `/patients/${me.id}/plan`, doc)).json, planBefore, "the therapy plan is untouched");

    const told = (await call("GET", at, doc)).json.suggestions[0];
    assert.deepEqual(Object.keys(told).sort(), ["createdAt", "id", "note", "product", "sessionId"], "the physio is not told what the patient did");
  });

  test("taken back by the physio, it is gone", async () => {
    const me = await patient("+919999900017");
    const doc = await doctor();
    const { id } = (await call("POST", `/patients/${me.id}/suggestions`, doc, { product: "foam-pad" })).json;
    await call("DELETE", `/patients/${me.id}/suggestions/${id}`, doc);
    assert.deepEqual((await call("GET", "/shop/suggestions", me.cookie)).json.suggestions, []);
    assert.equal((await call("POST", `/shop/suggestions/${id}/not-now`, me.cookie)).status, 404);
    assert.equal((await call("POST", `/patients/${me.id}/suggestions`, doc, { product: "foam-pad" })).status, 201, "and can be suggested again");
  });
});

describe("subscription", () => {
  test("not before the questions, not while a safety answer waits, not for a centre patient", async () => {
    const me = await patient("+919999900018");
    const { db } = await getDb();
    const why = async () => {
      const got = (await call("GET", "/subscription", me.cookie)).json;
      const buy = await call("POST", "/subscription", me.cookie, { plan: "every-month" });
      if (got.blocked) assert.deepEqual([buy.status, buy.json.why, got.plans, got.canBuy], [409, got.blocked.why, [], false]);
      return got.blocked?.why ?? null;
    };
    assert.equal(await why(), "questions");
    await finishQuestions(me.id);
    const [flag] = await db.insert(schema.safetyFlags).values({ clinicId: me.clinicId, userId: me.id, questionId: "s1", kind: "urgent_call", stopped: 1 }).returning();
    assert.equal(await why(), "safety");
    await db.update(schema.safetyFlags).set({ acknowledgedAt: new Date() }).where(eq(schema.safetyFlags.id, flag!.id));
    await db.update(schema.users).set({ origin: "centre" }).where(eq(schema.users.id, me.id));
    assert.equal(await why(), "centre");
    assert.equal((await paymentsOf(me.id)).length, 0);
  });

  test("offered once, only with no centre near, and the app stays open with or without it", async () => {
    const me = await patient("+919999900021");
    const { db } = await getDb();
    await db.update(schema.users).set({ origin: "direct" }).where(eq(schema.users.id, me.id)); // a clinic demo number, made a direct patient here
    const now = async () => (await call("GET", "/subscription", me.cookie)).json;
    assert.equal((await now()).offer, false, "not before the questions");
    await finishQuestions(me.id);
    await db.update(schema.users).set({ city: "Pune" }).where(eq(schema.users.id, me.id));
    assert.deepEqual([(await now()).offer, (await now()).blocked.why], [false, "centre"], "a city with a centre");
    await db.update(schema.users).set({ city: "Nagpur" }).where(eq(schema.users.id, me.id));
    const first = await now();
    assert.deepEqual([first.offer, first.everythingOpen, first.payments], [true, false, []]); // everythingOpen is upstream's open-testing switch: always false here
    await call("POST", "/subscription/offered", me.cookie);
    assert.deepEqual([(await now()).offer, (await now()).canBuy], [false, true], "not by itself again, and still to be found in Account");
    await call("POST", "/subscription", me.cookie, { plan: "every-month" });
    assert.deepEqual((await now()).payments.map((p: Json) => [p.takenPaise, p.test]), [[0, true]]);
    assert.equal((await call("POST", "/me/start-again", me.cookie)).status < 300, true);
    await finishQuestions(me.id);
    assert.equal((await now()).offer, true, "a fresh start is offered it again");
  });

  test("choose, pay (test), cancel, change your mind, and it ends on the day paid for", async () => {
    const me = await patient("+919999900019");
    await finishQuestions(me.id);
    const first = (await call("GET", "/subscription", me.cookie)).json;
    assert.deepEqual(first.plans.map((p: Json) => [p.slug, p.pricePaise, p.sample]), [["every-month", null, true], ["every-3-months", null, true]]);
    assert.equal(first.subscription, null);
    assert.equal((await call("POST", "/subscription", me.cookie, { plan: "every-day" })).status, 400);
    assert.equal((await call("POST", "/subscription", me.cookie, { plan: "every-month", pretend: "refused" })).status, 402);
    assert.equal((await call("GET", "/subscription", me.cookie)).json.subscription, null);

    const buys = await Promise.all([1, 2].map(() => call("POST", "/subscription", me.cookie, { plan: "every-month" })));
    assert.deepEqual(buys.map((b) => b.status).sort(), [201, 409], "two taps make one plan");
    const now = (await call("GET", "/subscription", me.cookie)).json;
    assert.deepEqual([now.subscription.state, now.subscription.test, now.subscription.plan.slug], ["active", true, "every-month"]);
    assert.match(now.notice.en, /No money is taken/);
    const until = now.subscription.paidUntil;

    const gone = (await call("POST", "/subscription/cancel", me.cookie)).json.subscription;
    assert.deepEqual([gone.state, gone.paidUntil], ["cancelled", until], "open until the day paid for");
    assert.equal((await call("POST", "/subscription/keep", me.cookie)).json.subscription.state, "active");
    assert.equal((await call("POST", "/subscription/cancel", me.cookie)).json.subscription.state, "cancelled");

    const real = clock.now;
    clock.now = () => new Date(Date.parse(until) + 1000);
    try {
      assert.equal((await call("GET", "/subscription", me.cookie)).json.subscription.state, "ended");
      assert.equal((await call("POST", "/subscription/cancel", me.cookie)).status, 409);
      assert.equal((await call("POST", "/subscription", me.cookie, { plan: "every-3-months" })).json.subscription.state, "active", "and can start again");
    } finally {
      clock.now = real;
    }
  });

  test("a month from the 31st is the last day of the next month", () => {
    const after = (d: string, n: number) => addMonths(new Date(`${d}T10:00:00Z`), n).toISOString();
    assert.equal(after("2027-01-31", 1), "2027-02-28T10:00:00.000Z");
    assert.equal(after("2026-12-26", 3), "2027-03-26T10:00:00.000Z");
    assert.equal(after("2026-12-31", 12), "2027-12-31T10:00:00.000Z");
  });

  test("starting again clears the basket, the suggestions, the test orders and the test plan", async () => {
    const me = await patient("+919999900020");
    await finishQuestions(me.id);
    await call("POST", "/subscription", me.cookie, { plan: "every-month" });
    await call("POST", `/patients/${me.id}/suggestions`, await doctor(), { product: "foam-pad" });
    await call("PUT", "/shop/basket/foam-pad", me.cookie, { quantity: 1 });
    const { id } = (await call("POST", "/shop/orders", me.cookie, { address: ADDRESS })).json.order;
    await call("POST", `/shop/orders/${id}/pay`, me.cookie, {});
    await call("PUT", "/shop/basket/neck-pillow", me.cookie, { quantity: 1 });
    assert.equal((await call("POST", "/me/start-again", me.cookie)).status < 300, true);
    assert.equal((await call("GET", "/shop/basket", me.cookie)).json.count, 0);
    assert.deepEqual((await call("GET", "/shop/orders", me.cookie)).json.orders, []);
    assert.deepEqual((await call("GET", "/shop/suggestions", me.cookie)).json.suggestions, []);
    assert.equal((await call("GET", "/subscription", me.cookie)).json.subscription, null);
    assert.equal((await paymentsOf(me.id)).length, 0);
  });
});
