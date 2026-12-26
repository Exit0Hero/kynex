import { randomUUID } from "node:crypto";
import { openTesting } from "../auth/open-testing.ts";
import { seesSamples } from "./catalogue.ts";

/**
 * Paying, kept behind one door so that a payment company can be plugged in later without touching the shop.
 *
 * Today there is ONE provider, "test": it talks to nobody, takes nothing, and says so. It works only for test
 * accounts while open testing is on, so it goes away by itself before real patients come in. KYNEX_TEST_PAY=off
 * turns it off sooner. With no provider the shop can be looked at but nothing can be ordered.
 *
 * To add a real one: write a PayProvider, return it from providerFor, and have the company's server message
 * ("webhook") call settleOrder / settleSubscription, which already refuse a second or a wrong payment.
 * Which provider is allowed depends on what is sold and where (rules checked on 26 Dec 2026, see
 * docs/SHOP.md): goods must NOT go through the app stores; a subscription sold inside the iPhone app must.
 */
export interface PayRequest {
  /** Sent to the provider so that the same purchase is never charged twice. */
  key: string;
  /** null = the price is not decided. Only the test provider accepts that. */
  amountPaise: number | null;
  /** Test only: what the tester asked to see. */
  pretend: "paid" | "refused";
}
export interface PayResult {
  outcome: "paid" | "refused";
  reference: string;
  takenPaise: number;
}
export interface PayProvider {
  name: string;
  test: boolean;
  pay(request: PayRequest): Promise<PayResult>;
}

export const testProvider: PayProvider = {
  name: "test",
  test: true,
  pay: async ({ pretend }) => ({ outcome: pretend, reference: `test-${randomUUID()}`, takenPaise: 0 }),
};

/** The provider for this person, or null when buying is not open. */
export function providerFor(user: { role: string; mobile: string | null }): PayProvider | null {
  if (openTesting() && process.env.KYNEX_TEST_PAY !== "off" && user.role === "patient" && seesSamples(user)) return testProvider;
  return null;
}

/** Shown wherever the test provider is used. */
export const TEST_NOTICE = {
  en: "Test only. No money is taken and nothing is sent.",
  hi: "यह सिर्फ़ टेस्ट है। कोई पैसा नहीं कटेगा और कुछ भेजा नहीं जाएगा।",
};
export const NOT_OPEN = { error: "Buying is not open yet." };

/** Stops a payment being recorded against something it does not fit. */
export function mustFit(provider: PayProvider, result: PayResult, of: { test: boolean; pricePaise: number | null }) {
  if (provider.test !== of.test) throw new Error("A test payment and a real purchase can never be mixed.");
  const right = provider.test || result.outcome === "refused" ? 0 : of.pricePaise;
  if (right === null || result.takenPaise !== right) throw new Error("The amount taken is not the amount asked for.");
}
