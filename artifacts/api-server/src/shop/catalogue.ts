import { getDb, schema } from "@kynex/db";
import { and, asc, eq } from "drizzle-orm";
import { openTesting } from "../auth/open-testing.ts";
import { isTestAccount } from "../auth/reset-journey.ts";

const { shopProducts, subscriptionPlans } = schema;

/**
 * SAMPLES, to build and try the shop with. They are not QI Spine's product list or plans. No price is given because
 * none is decided, and the lines say only what a thing is, never what it does for pain. They are shown to test accounts
 * only: a real patient sees nothing until the company's own list is in the table with `sample` = false.
 */
const SAMPLE_PRODUCTS = [
  { slug: "lower-back-cushion", name: "Lower back support cushion", nameHi: "कमर का सपोर्ट कुशन", line: "A cushion for your chair or car seat.", lineHi: "कुर्सी या गाड़ी की सीट के लिए कुशन।" },
  { slug: "neck-pillow", name: "Neck pillow", nameHi: "गर्दन का तकिया", line: "A pillow for sleeping.", lineHi: "सोने के लिए तकिया।" },
  { slug: "resistance-bands", name: "Resistance bands", nameHi: "रेज़िस्टेंस बैंड", line: "Stretchy bands for exercises at home.", lineHi: "घर पर एक्सरसाइज़ के लिए खिंचने वाले बैंड।" },
  { slug: "foam-pad", name: "Foam pad", nameHi: "फ़ोम पैड", line: "A soft pad to stand or kneel on.", lineHi: "खड़े होने या घुटने टिकाने के लिए मुलायम पैड।" },
];
const SAMPLE_PLANS = [
  { slug: "every-month", name: "Every month", nameHi: "हर महीने", months: 1 },
  { slug: "every-3-months", name: "Every 3 months", nameHi: "हर 3 महीने", months: 3 },
];

/** Delivery charge for an order. null = the company has not decided it. */
export const DELIVERY_PAISE: number | null = null;

/** Adds the samples once. A row that is already there, or was changed since, is left alone. */
export async function ensureShop(): Promise<void> {
  const { db } = await getDb();
  await db.insert(shopProducts).values(SAMPLE_PRODUCTS.map((p, sort) => ({ ...p, sort }))).onConflictDoNothing();
  await db.insert(subscriptionPlans).values(SAMPLE_PLANS.map((p, sort) => ({ ...p, sort }))).onConflictDoNothing();
}

/** Who may see made-up products and plans: test patients, and staff while open testing is on. */
export const seesSamples = (user: { role: string; mobile: string | null }) => (user.role === "patient" ? isTestAccount(user.mobile) : openTesting());

type Product = typeof shopProducts.$inferSelect;
export const productDto = (p: Product) => ({ slug: p.slug, name: { en: p.name, hi: p.nameHi }, line: { en: p.line, hi: p.lineHi }, pricePaise: p.pricePaise, sample: p.sample });

export async function productsFor(samples: boolean): Promise<Product[]> {
  const { db } = await getDb();
  return db
    .select()
    .from(shopProducts)
    .where(and(eq(shopProducts.active, true), samples ? undefined : eq(shopProducts.sample, false)))
    .orderBy(asc(shopProducts.sort), asc(shopProducts.name));
}

export async function plansFor(samples: boolean) {
  const { db } = await getDb();
  return db
    .select()
    .from(subscriptionPlans)
    .where(and(eq(subscriptionPlans.active, true), samples ? undefined : eq(subscriptionPlans.sample, false)))
    .orderBy(asc(subscriptionPlans.sort));
}

/** Adds up lines. One price that is not decided makes the whole sum not decided: never a wrong total. */
export function sumOf(lines: { pricePaise: number | null; quantity: number }[]): number | null {
  let total = 0;
  for (const l of lines) {
    if (l.pricePaise === null) return null;
    total += l.pricePaise * l.quantity;
  }
  return total;
}
