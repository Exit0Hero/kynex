import { useQuery } from "@tanstack/react-query";

/**
 * The shop, the product a physio suggested, and the plan (drawings approved 26 Dec 2026): the app's calls to the Kynex
 * server (artifacts/api-server/src/routes/shop.ts and subscription.ts). No payment company is connected. The only way to
 * "pay" is the server's test step, which takes nothing.
 */
type Both = { en: string; hi: string };
export interface Product {
  slug: string;
  name: Both;
  line: Both;
  /** Whole paise. null = not decided, shown as "Sample price". */
  pricePaise: number | null;
  sample: boolean;
}
export interface Address {
  name: string;
  mobile: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
}
export interface Basket {
  lines: { product: Product; quantity: number }[];
  count: number;
  itemsPaise: number | null;
  deliveryPaise: number | null;
  totalPaise: number | null;
  lastAddress: Address | null;
  canOrder: boolean;
  /** Set while the test payment is on. */
  notice: Both | null;
}
export interface Order {
  id: string;
  number: string;
  status: "to_pay" | "placed" | "sent" | "delivered" | "cancelled";
  test: boolean;
  notice: Both | null;
  address: Address;
  totalPaise: number | null;
  placedAt: string | null;
  items: { slug: string; name: Both; pricePaise: number | null; quantity: number }[];
}
export interface Suggestion {
  id: string;
  sessionId: string | null;
  note: string;
  product: Product;
  /** Only the patient is told "not_now" or "ordered". */
  state?: "open" | "not_now" | "ordered";
}
export interface Plan {
  slug: string;
  name: Both;
  months: number;
  pricePaise: number | null;
  sample: boolean;
}
export interface PlanState {
  plans: Plan[];
  blocked: { why: "questions" | "safety" | "centre"; words: string } | null;
  canBuy: boolean;
  /** Show "What you get" by itself now. True once. */
  offer: boolean;
  /** The whole app stays open with or without a plan. */
  everythingOpen: boolean;
  payments: { id: string; at: string; takenPaise: number; test: boolean }[];
  notice: Both | null;
  subscription: { state: "active" | "cancelled" | "ended"; plan: Plan; startedAt: string; paidUntil: string; test: boolean } | null;
}

/** A refusal the screen can act on: which address line to fix, or a payment that did not go through (402). */
export class ShopError extends Error {
  status: number;
  field?: keyof Address;
  constructor(message: string, status: number, field?: keyof Address) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

async function call<T>(path: string, method: "GET" | "POST" | "PUT" | "DELETE" = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ShopError("Can't reach Kynex. Check your connection and try again.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; field?: keyof Address };
  if (!res.ok) throw new ShopError(data.error ?? "Something went wrong. Please try again.", res.status, data.field);
  return data;
}

/** What the tester asked the test payment to do. */
export type Pretend = "paid" | "refused";

export const PRODUCTS_KEY = ["shop", "products"] as const;
export const BASKET_KEY = ["shop", "basket"] as const;
export const ORDERS_KEY = ["shop", "orders"] as const;
export const SUGGESTIONS_KEY = ["shop", "suggestions"] as const;
export const PLAN_KEY = ["plan"] as const;

export const fetchPlan = () => call<PlanState>("/subscription");
export const useProducts = () => useQuery({ queryKey: PRODUCTS_KEY, queryFn: () => call<{ products: Product[] }>("/shop/products").then((r) => r.products), staleTime: 5 * 60_000, retry: 0 });
export const useBasket = () => useQuery({ queryKey: BASKET_KEY, queryFn: () => call<Basket>("/shop/basket"), retry: 0 });
export const useOrders = () => useQuery({ queryKey: ORDERS_KEY, queryFn: () => call<{ orders: Order[] }>("/shop/orders").then((r) => r.orders), retry: 0 });
export const useSuggestions = () => useQuery({ queryKey: SUGGESTIONS_KEY, queryFn: () => call<{ suggestions: Suggestion[] }>("/shop/suggestions").then((r) => r.suggestions), retry: 0 });
export const usePlan = (enabled = true) => useQuery({ queryKey: PLAN_KEY, queryFn: fetchPlan, retry: 0, enabled });

export const setQuantity = (slug: string, quantity: number) => call<Basket>(`/shop/basket/${slug}`, "PUT", { quantity });
export const makeOrder = (address: Address) => call<{ order: Order }>("/shop/orders", "POST", { address }).then((r) => r.order);
export const payOrder = (id: string, pretend: Pretend) => call<{ order: Order }>(`/shop/orders/${id}/pay`, "POST", { pretend }).then((r) => r.order);
export const cancelOrder = (id: string) => call<{ order: Order }>(`/shop/orders/${id}/cancel`, "POST").then((r) => r.order);
export const suggestionNotNow = (id: string) => call<{ ok: true }>(`/shop/suggestions/${id}/not-now`, "POST");

export const planOffered = () => call<{ ok: true }>("/subscription/offered", "POST");
export const startPlan = (plan: string, pretend: Pretend) => call<PlanState>("/subscription", "POST", { plan, pretend });
export const cancelPlan = () => call<PlanState>("/subscription/cancel", "POST");
export const keepPlan = () => call<PlanState>("/subscription/keep", "POST");

/** The physio's side. It never says whether the patient bought it. */
export const patientSuggestionsKey = (patientId: string) => ["shop", "patient-suggestions", patientId] as const;
export const patientSuggestions = (patientId: string) => call<{ suggestions: Suggestion[] }>(`/patients/${patientId}/suggestions`).then((r) => r.suggestions);
export const suggest = (patientId: string, body: { product: string; note: string; sessionId: string }) => call<Suggestion>(`/patients/${patientId}/suggestions`, "POST", body);
export const takeBack = (patientId: string, id: string) => call<{ ok: true }>(`/patients/${patientId}/suggestions/${id}`, "DELETE");
