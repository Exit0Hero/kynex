import { getDb, schema, type Db, type OrderAddress } from "@kynex/db";
import { and, asc, desc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { requireRole } from "../auth/sessions.ts";
import { isUuid, patientFor } from "../care/access.ts";
import { logActivity } from "../care/activity.ts";
import { clock } from "../care/time.ts";
import { DELIVERY_PAISE, productDto, productsFor, seesSamples, sumOf } from "../shop/catalogue.ts";
import { mustFit, NOT_OPEN, providerFor, TEST_NOTICE, type PayProvider, type PayResult } from "../shop/pay.ts";

const { basketItems, orderItems, orders, payments, productSuggestions, sessions, shopProducts, users } = schema;

/**
 * The shop, and the product a physio may suggest (director's direction, 26 Dec 2026).
 *
 * - Buying never touches the therapy plan, and a suggestion never blocks anything.
 * - A product is only ever put forward by the patient's own physio. Kynex never picks one from the patient's answers,
 *   pain or sessions (Apple's rule 5.1.3 also forbids using health details for marketing).
 * - The physio is never told whether the patient bought it or said "Not now".
 * - Family never sees the shop, the basket or an order.
 */
export const shopRouter = Router();

const patient = requireRole("patient");
const staff = requireRole("clinician", "admin");
const noStore = (res: Response) => res.setHeader("Cache-Control", "no-store");
const GONE = { error: "That product isn't in the shop any more." };
const NO_ORDER = { error: "No such order." };

/** The basket with its sums. Things no longer sold drop out of it. */
async function basketOf(user: NonNullable<Request["user"]>, db: Pick<Db, "select">) {
  const rows = await db
    .select({ product: shopProducts, quantity: basketItems.quantity })
    .from(basketItems)
    .innerJoin(shopProducts, eq(shopProducts.id, basketItems.productId))
    .where(and(eq(basketItems.userId, user.id), eq(shopProducts.active, true), seesSamples(user) ? undefined : eq(shopProducts.sample, false)))
    .orderBy(asc(basketItems.createdAt));
  const itemsPaise = sumOf(rows.map((r) => ({ pricePaise: r.product.pricePaise, quantity: r.quantity })));
  return { rows, itemsPaise, totalPaise: itemsPaise === null || DELIVERY_PAISE === null ? null : itemsPaise + DELIVERY_PAISE };
}

async function sendBasket(req: Request, res: Response) {
  const user = req.user!;
  const { db } = await getDb();
  const b = await basketOf(user, db);
  const [last] = await db.select({ address: orders.address }).from(orders).where(eq(orders.userId, user.id)).orderBy(desc(orders.createdAt)).limit(1);
  const provider = providerFor(user);
  noStore(res);
  res.json({
    lines: b.rows.map((r) => ({ product: productDto(r.product), quantity: r.quantity })),
    count: b.rows.reduce((n, r) => n + r.quantity, 0),
    itemsPaise: b.itemsPaise,
    deliveryPaise: DELIVERY_PAISE,
    totalPaise: b.totalPaise,
    /** So nobody over 50 types the same address twice. */
    lastAddress: last?.address ?? null,
    canOrder: provider !== null,
    notice: provider?.test ? TEST_NOTICE : null,
  });
}

/* ---------------- Products and basket ---------------- */

shopRouter.get("/shop/products", requireRole("patient", "clinician", "admin"), async (req, res) => {
  noStore(res);
  res.json({ products: (await productsFor(seesSamples(req.user!))).map(productDto) });
});

shopRouter.get("/shop/basket", patient, sendBasket);

/** How many of a product are in the basket. 0 takes it out. */
shopRouter.put("/shop/basket/:slug", patient, async (req, res) => {
  const user = req.user!;
  const quantity = (req.body as { quantity?: unknown } | undefined)?.quantity;
  if (typeof quantity !== "number" || !Number.isInteger(quantity) || quantity < 0 || quantity > 10) return void res.status(400).json({ error: "Choose between 1 and 10." });
  const { db } = await getDb();
  const slug = String(req.params.slug);
  if (quantity === 0) {
    // Also for something that has since left the shop.
    const [any] = await db.select({ id: shopProducts.id }).from(shopProducts).where(eq(shopProducts.slug, slug));
    if (any) await db.delete(basketItems).where(and(eq(basketItems.userId, user.id), eq(basketItems.productId, any.id)));
  } else {
    const product = (await productsFor(seesSamples(user))).find((p) => p.slug === slug);
    if (!product) return void res.status(404).json(GONE);
    await db
      .insert(basketItems)
      .values({ clinicId: user.clinicId, userId: user.id, productId: product.id, quantity })
      .onConflictDoUpdate({ target: [basketItems.userId, basketItems.productId], set: { quantity } });
  }
  await sendBasket(req, res);
});

/* ---------------- Orders ---------------- */

const text = (v: unknown, max: number) => (typeof v === "string" && v.trim().length <= max ? v.trim() : "");

/** Checks an address one field at a time, so the screen can point at the one to fix. */
export function readAddress(body: unknown): { address: OrderAddress } | { field: keyof OrderAddress; error: string } {
  const b = (body ?? {}) as Record<string, unknown>;
  const address: OrderAddress = {
    name: text(b.name, 80),
    mobile: text(b.mobile, 20).replace(/[\s-]/g, "").replace(/^(\+91|0)/, ""),
    line1: text(b.line1, 120),
    line2: text(b.line2, 120),
    city: text(b.city, 60),
    state: text(b.state, 60),
    pincode: text(b.pincode, 10).replace(/\s/g, ""),
  };
  if (!address.name) return { field: "name", error: "Who should it be delivered to?" };
  if (!/^[6-9]\d{9}$/.test(address.mobile)) return { field: "mobile", error: "Please check the mobile number. It has 10 digits." };
  if (!/^[1-9]\d{5}$/.test(address.pincode)) return { field: "pincode", error: "Please check the PIN code. It has 6 digits." };
  if (!address.line1) return { field: "line1", error: "Please add the house or flat, and the street." };
  if (!address.city) return { field: "city", error: "Please add the city." };
  if (!address.state) return { field: "state", error: "Please add the state." };
  return { address };
}

/** Easy to read out on the phone: no 0/O, 1/I/L. */
const LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
const orderNumber = (test: boolean) => `${test ? "TEST" : "KX"}-${Array.from({ length: 6 }, () => LETTERS[randomInt(LETTERS.length)]).join("")}`;

async function orderViews(userId: string, id?: string) {
  const { db } = await getDb();
  const list = await db
    .select()
    .from(orders)
    .where(and(eq(orders.userId, userId), id ? eq(orders.id, id) : ne(orders.status, "to_pay")))
    .orderBy(desc(orders.createdAt));
  if (!list.length) return [];
  const items = await db
    .select({ item: orderItems, slug: shopProducts.slug })
    .from(orderItems)
    .innerJoin(shopProducts, eq(shopProducts.id, orderItems.productId))
    .where(inArray(orderItems.orderId, list.map((o) => o.id)))
    .orderBy(asc(shopProducts.sort));
  return list.map((o) => ({
    id: o.id,
    number: o.number,
    status: o.status,
    test: o.test,
    notice: o.test ? TEST_NOTICE : null,
    address: o.address,
    totalPaise: o.totalPaise,
    placedAt: o.placedAt,
    cancelledAt: o.cancelledAt,
    items: items.filter((i) => i.item.orderId === o.id).map(({ item, slug }) => ({ slug, name: { en: item.name, hi: item.nameHi }, pricePaise: item.pricePaise, quantity: item.quantity })),
  }));
}

/** Makes the order summary from the basket. It is not an order until it is paid; asking again replaces it. */
shopRouter.post("/shop/orders", patient, async (req, res) => {
  const user = req.user!;
  const provider = providerFor(user);
  if (!provider) return void res.status(503).json(NOT_OPEN);
  const read = readAddress((req.body as { address?: unknown } | undefined)?.address);
  if (!("address" in read)) return void res.status(400).json(read);
  const { db } = await getDb();
  const id = await db.transaction(async (tx) => {
    // One at a time for a person, so two taps never make two orders.
    await tx.execute(sql`select id from users where id = ${user.id} for update`);
    const b = await basketOf(user, tx);
    if (!b.rows.length) return "empty";
    // Real money only for what the company has confirmed and priced.
    if (!provider.test && (b.totalPaise === null || b.rows.some((r) => r.product.sample))) return "not-ready";
    await tx.delete(orders).where(and(eq(orders.userId, user.id), eq(orders.status, "to_pay")));
    const [o] = await tx
      .insert(orders)
      .values({ clinicId: user.clinicId, userId: user.id, number: orderNumber(provider.test), test: provider.test, address: read.address, totalPaise: b.totalPaise })
      .returning({ id: orders.id });
    await tx.insert(orderItems).values(
      b.rows.map((r) => ({ orderId: o!.id, productId: r.product.id, name: r.product.name, nameHi: r.product.nameHi, pricePaise: r.product.pricePaise, quantity: r.quantity })),
    );
    return o!.id;
  });
  if (id === "empty") return void res.status(409).json({ error: "Your basket is empty." });
  if (id === "not-ready") return void res.status(503).json(NOT_OPEN);
  noStore(res);
  res.status(201).json({ order: (await orderViews(user.id, id))[0] });
});

/**
 * Records what the provider said about an order. Safe to call twice: an order already placed stays as it is.
 * A real provider's server message must come through here too.
 */
export async function settleOrder(orderId: string, provider: PayProvider, result: PayResult): Promise<void> {
  const { db } = await getDb();
  await db.transaction(async (tx) => {
    const [o] = await tx.select().from(orders).where(eq(orders.id, orderId)).for("update");
    if (!o || o.status !== "to_pay") return;
    mustFit(provider, result, { test: o.test, pricePaise: o.totalPaise });
    await tx.insert(payments).values({ clinicId: o.clinicId, userId: o.userId, orderId: o.id, provider: provider.name, reference: result.reference, test: provider.test, outcome: result.outcome, takenPaise: result.takenPaise });
    if (result.outcome !== "paid") return;
    await tx.update(orders).set({ status: "placed", placedAt: clock.now() }).where(eq(orders.id, o.id));
    const bought = await tx.select({ id: orderItems.productId }).from(orderItems).where(eq(orderItems.orderId, o.id));
    await tx.delete(basketItems).where(and(eq(basketItems.userId, o.userId), inArray(basketItems.productId, bought.map((x) => x.id))));
  });
}

const ownOrder = async (req: Request) => (isUuid(req.params.id) ? (await orderViews(req.user!.id, req.params.id))[0] : undefined);

shopRouter.post("/shop/orders/:id/pay", patient, async (req, res) => {
  const provider = providerFor(req.user!);
  if (!provider) return void res.status(503).json(NOT_OPEN);
  const order = await ownOrder(req);
  if (!order) return void res.status(404).json(NO_ORDER);
  if (order.status === "to_pay") {
    const pretend = (req.body as { pretend?: unknown } | undefined)?.pretend === "refused" ? "refused" : "paid";
    await settleOrder(order.id, provider, await provider.pay({ key: order.id, amountPaise: order.totalPaise, pretend }));
  }
  const now = (await ownOrder(req))!;
  noStore(res);
  if (now.status === "to_pay") return void res.status(402).json({ error: "The payment did not go through. Your basket is kept.", order: now });
  res.json({ order: now });
});

shopRouter.get("/shop/orders", patient, async (req, res) => {
  noStore(res);
  res.json({ orders: await orderViews(req.user!.id) });
});

shopRouter.get("/shop/orders/:id", patient, async (req, res) => {
  const order = await ownOrder(req);
  if (!order) return void res.status(404).json(NO_ORDER);
  noStore(res);
  res.json({ order });
});

/** Before it is sent. A real order will also need the money given back, through its provider. */
shopRouter.post("/shop/orders/:id/cancel", patient, async (req, res) => {
  const order = await ownOrder(req);
  if (!order) return void res.status(404).json(NO_ORDER);
  const { db } = await getDb();
  const done = await db
    .update(orders)
    .set({ status: "cancelled", cancelledAt: clock.now() })
    .where(and(eq(orders.id, order.id), eq(orders.status, "placed"), eq(orders.test, true)))
    .returning({ id: orders.id });
  if (!done.length && order.status !== "cancelled") return void res.status(409).json({ error: "This order can't be cancelled here any more. Please call us." });
  noStore(res);
  res.json({ order: await ownOrder(req) });
});

/* ---------------- Suggested by your physio ---------------- */

/** What the patient sees in a report. */
shopRouter.get("/shop/suggestions", patient, async (req, res) => {
  const user = req.user!;
  const { db } = await getDb();
  const rows = await db
    .select({ s: productSuggestions, product: shopProducts })
    .from(productSuggestions)
    .innerJoin(shopProducts, eq(shopProducts.id, productSuggestions.productId))
    .where(and(eq(productSuggestions.patientId, user.id), ne(productSuggestions.status, "withdrawn"), eq(shopProducts.active, true), seesSamples(user) ? undefined : eq(shopProducts.sample, false)))
    .orderBy(desc(productSuggestions.createdAt));
  const oldest = rows.at(-1)?.s.createdAt;
  const bought = oldest
    ? await db
        .select({ productId: orderItems.productId, at: orders.placedAt })
        .from(orderItems)
        .innerJoin(orders, eq(orders.id, orderItems.orderId))
        .where(and(eq(orders.userId, user.id), inArray(orders.status, ["placed", "sent", "delivered"]), gte(orders.placedAt, oldest)))
    : [];
  noStore(res);
  res.json({
    suggestions: rows.map(({ s, product }) => ({
      id: s.id,
      sessionId: s.sessionId,
      note: s.note,
      createdAt: s.createdAt,
      product: productDto(product),
      state: bought.some((b) => b.productId === s.productId && b.at! >= s.createdAt) ? "ordered" : s.status,
    })),
  });
});

shopRouter.post("/shop/suggestions/:id/not-now", patient, async (req, res) => {
  if (!isUuid(req.params.id)) return void res.status(404).json({ error: "No such suggestion." });
  const { db } = await getDb();
  const [row] = await db
    .update(productSuggestions)
    .set({ status: "not_now", answeredAt: clock.now() })
    .where(and(eq(productSuggestions.id, req.params.id), eq(productSuggestions.patientId, req.user!.id), inArray(productSuggestions.status, ["open", "not_now"])))
    .returning({ id: productSuggestions.id });
  if (!row) return void res.status(404).json({ error: "No such suggestion." });
  res.json({ ok: true });
});

const NO_PATIENT = { error: "No such patient in your list." };
const patientOf = async (req: Request) => (isUuid(req.params.patientId) ? patientFor(req.user!, req.params.patientId) : null);

/** What the physio has suggested. It never says whether the patient bought it or not. */
shopRouter.get("/patients/:patientId/suggestions", staff, async (req, res) => {
  const who = await patientOf(req);
  if (!who) return void res.status(404).json(NO_PATIENT);
  const { db } = await getDb();
  const rows = await db
    .select({ s: productSuggestions, product: shopProducts })
    .from(productSuggestions)
    .innerJoin(shopProducts, eq(shopProducts.id, productSuggestions.productId))
    .where(and(eq(productSuggestions.patientId, who.id), ne(productSuggestions.status, "withdrawn")))
    .orderBy(desc(productSuggestions.createdAt));
  noStore(res);
  res.json({ suggestions: rows.map(({ s, product }) => ({ id: s.id, sessionId: s.sessionId, note: s.note, createdAt: s.createdAt, product: productDto(product) })) });
});

shopRouter.post("/patients/:patientId/suggestions", staff, async (req, res) => {
  const who = await patientOf(req);
  if (!who) return void res.status(404).json(NO_PATIENT);
  const body = (req.body ?? {}) as { product?: unknown; note?: unknown; sessionId?: unknown };
  const note = typeof body.note === "string" ? body.note.trim() : "";
  if (note.length > 200) return void res.status(400).json({ error: "Keep the note to 200 letters." });
  const { db } = await getDb();
  const [person] = await db.select({ mobile: users.mobile, role: users.role }).from(users).where(eq(users.id, who.id));
  const product = (await productsFor(seesSamples(person!))).find((p) => p.slug === body.product);
  if (!product) return void res.status(400).json({ error: "Pick a product from the shop." });
  let sessionId: string | null = null;
  if (body.sessionId !== undefined && body.sessionId !== null) {
    const [own] = isUuid(body.sessionId) ? await db.select({ id: sessions.id }).from(sessions).where(and(eq(sessions.id, body.sessionId), eq(sessions.patientId, who.id))) : [];
    if (!own) return void res.status(400).json({ error: "That report isn't this patient's." });
    sessionId = own.id;
  }
  const [row] = await db
    .insert(productSuggestions)
    .values({ clinicId: who.clinicId, patientId: who.id, productId: product.id, sessionId, suggestedBy: req.user!.id, note })
    .onConflictDoNothing()
    .returning();
  if (!row) return void res.status(409).json({ error: "You have already suggested this." });
  await logActivity({ user: req.user!, patientId: who.id, kind: "note.product", summary: `${req.user!.displayName} suggested ${product.name} to ${who.displayName}.` });
  res.status(201).json({ id: row.id, sessionId, note, createdAt: row.createdAt, product: productDto(product) });
});

shopRouter.delete("/patients/:patientId/suggestions/:id", staff, async (req, res) => {
  const who = await patientOf(req);
  if (!who) return void res.status(404).json(NO_PATIENT);
  const { db } = await getDb();
  if (isUuid(req.params.id)) await db.update(productSuggestions).set({ status: "withdrawn" }).where(and(eq(productSuggestions.id, req.params.id), eq(productSuggestions.patientId, who.id)));
  res.json({ ok: true });
});
