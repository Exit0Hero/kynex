import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { clinics } from "./clinics.ts";
import { sessions } from "./sessions.ts";
import { users } from "./users.ts";

// The Kynex shop, the physio's product suggestion and the subscription (director's direction, 26 Dec 2026).
// Money is whole paise, never a decimal. An empty price means "not decided yet": it is shown as a sample price, a total
// with one in it is empty too, and nothing real can ever be charged for it.

/** What the shop sells. One list for every centre, so no clinic_id (like `exercises`). */
export const shopProducts = pgTable(
  "shop_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    nameHi: text("name_hi").notNull(),
    /** One plain line saying what it is. Never a promise about pain or recovery. */
    line: text("line").notNull(),
    lineHi: text("line_hi").notNull(),
    pricePaise: integer("price_paise"),
    /** true = made up to build the shop with. The company has not confirmed it, so it can only go into a test order. */
    sample: boolean("sample").notNull().default(true),
    active: boolean("active").notNull().default(true),
    sort: integer("sort").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("shop_products_price", sql`${t.pricePaise} is null or ${t.pricePaise} > 0`)],
);

/** A product a physio put in a patient's report. The patient may ignore it; it never touches their plan. */
export const productSuggestions = pgTable(
  "product_suggestions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    patientId: uuid("patient_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => shopProducts.id),
    /** The session report it is shown in. Empty = the newest report. */
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "set null" }),
    suggestedBy: uuid("suggested_by").references(() => users.id, { onDelete: "set null" }),
    note: text("note").notNull().default(""),
    /** open, not_now (the patient's choice) or withdrawn (the physio took it back). */
    status: text("status").notNull().default("open"),
    answeredAt: timestamp("answered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("product_suggestions_patient_idx").on(t.patientId),
    // The same product is never suggested twice at once.
    uniqueIndex("product_suggestions_one_open").on(t.patientId, t.productId).where(sql`${t.status} = 'open'`),
  ],
);

/** One line of a patient's basket. */
export const basketItems = pgTable(
  "basket_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => shopProducts.id),
    quantity: integer("quantity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("basket_items_user_product").on(t.userId, t.productId), check("basket_items_quantity", sql`${t.quantity} between 1 and 10`)],
);

export interface OrderAddress {
  name: string;
  mobile: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}

export const ORDER_STATUSES = ["to_pay", "placed", "sent", "delivered", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** What the patient reads out on the phone, e.g. TEST-7K2M9Q. */
    number: text("number").notNull().unique(),
    status: text("status").$type<OrderStatus>().notNull().default("to_pay"),
    /** true = made with the test pay step: nobody paid and nothing is sent. */
    test: boolean("test").notNull(),
    address: jsonb("address").$type<OrderAddress>().notNull(),
    /** Empty while any price in it is not decided. */
    totalPaise: integer("total_paise"),
    placedAt: timestamp("placed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("orders_user_idx").on(t.userId),
    // One order at a time waits for payment, so pressing the button twice never makes two.
    uniqueIndex("orders_one_to_pay").on(t.userId).where(sql`${t.status} = 'to_pay'`),
  ],
);

/** What was in an order, as it was named and priced that day. */
export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => shopProducts.id),
    name: text("name").notNull(),
    nameHi: text("name_hi").notNull(),
    pricePaise: integer("price_paise"),
    quantity: integer("quantity").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

/** The plans an app-only patient can choose from. */
export const subscriptionPlans = pgTable(
  "subscription_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    slug: text("slug").notNull().unique(),
    name: text("name").notNull(),
    nameHi: text("name_hi").notNull(),
    /** How long one payment lasts. The app stores allow 1, 2, 3, 6 and 12 months. */
    months: integer("months").notNull(),
    pricePaise: integer("price_paise"),
    sample: boolean("sample").notNull().default(true),
    active: boolean("active").notNull().default(true),
    sort: integer("sort").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("subscription_plans_price", sql`${t.pricePaise} is null or ${t.pricePaise} > 0`)],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id),
    /** Who takes the money, and so who cancels it: test now; later apple, google or a card/UPI company. */
    provider: text("provider").notNull(),
    test: boolean("test").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    /** Paid up to here. A real provider moves it on at each renewal; the test one never renews. */
    paidUntil: timestamp("paid_until", { withTimezone: true }).notNull(),
    /** The patient cancelled: no more payments, and the app stays open until paid_until. */
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("subscriptions_user_idx").on(t.userId)],
);

/** Every attempt to pay, for an order or a subscription. Card, bank and UPI details are never stored. */
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clinicId: uuid("clinic_id")
      .notNull()
      .references(() => clinics.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").references(() => orders.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, { onDelete: "cascade" }),
    provider: text("provider").notNull(),
    /** The provider's own number for this payment. */
    reference: text("reference").notNull(),
    test: boolean("test").notNull(),
    /** paid or refused. */
    outcome: text("outcome").notNull(),
    /** Money really taken. The database itself refuses a test payment with anything here but 0. */
    takenPaise: integer("taken_paise").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("payments_user_idx").on(t.userId),
    unique("payments_provider_reference").on(t.provider, t.reference),
    check("payments_test_takes_nothing", sql`(${t.provider} = 'test') = ${t.test} and (not ${t.test} or ${t.takenPaise} = 0)`),
  ],
);
