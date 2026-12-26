/** QI Spine centres and the patient's journey: the app's calls to the Kynex server (api-server/src/routes/centres.ts). */
export type RegionId = "mumbai" | "delhi" | "bengaluru" | "pune" | "hyderabad";
export type Near = { by: "km"; km: number } | { by: "pin" } | { by: "district" } | { by: "city" };

export interface Centre {
  id: string;
  name: string;
  nameHi: string;
  city: string;
  region: RegionId;
  address: string;
  pin: string;
  mapsUrl: string;
}
export type NearCentre = Centre & { near: Near; closest: boolean };
export interface PlaceShown {
  label: string;
  pin: string | null;
  /** Only the city is known: the area or PIN code would find the nearest. */
  cityOnly: boolean;
  /** False: matched by its sound only, so it is read back before it is used. */
  sure: boolean;
}
export interface FoundNear {
  found: "near";
  place: PlaceShown;
  region: { id: RegionId; name: string; nameHi: string };
  centres: NearCentre[];
}
export type CentreSearch = FoundNear | { found: "none"; place: PlaceShown } | { found: "ask"; why: "unknown-pin" | "unknown-place" | "several-places"; options: { label: string; pin: string }[] };

export interface AllCentres {
  credit: string | null;
  regions: { id: RegionId; name: string; nameHi: string; centres: Centre[] }[];
}

/**
 * The patient's journey, one answer for the whole app. "Book my visit" is for `way` "centre"; a subscription is never
 * offered to them. `visit` is their booking still to come. See api-server/src/centres/journey.ts.
 */
export interface Journey {
  way: "centre" | "app" | null;
  chosen: boolean;
  nearCentre: boolean | null;
  centre: Centre | null;
  visit: { id: string; centre: Centre; startsAt: string; day: string; minute: number; test: boolean } | null;
}
export const JOURNEY_KEY = ["journey"] as const;

async function call<T>(path: string, method: "GET" | "POST" | "PUT" = "GET", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error("Can't reach Kynex. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data;
}

/** The place goes in the body, never in the address, so where someone lives is not written in a log. */
export const searchCentres = (place: string) => call<CentreSearch>("/centres/search", "POST", { place });
export const fetchCentres = () => call<AllCentres>("/centres");
export const fetchJourney = () => call<Journey>("/journey");
export const chooseJourney = (choice: { way: "centre"; centreId: string } | { way: "app" }, home: PlaceShown | null) =>
  call<Journey>("/journey", "PUT", { ...choice, ...(home ? { place: home.label.replace(/, \d{6}$/, ""), pin: home.pin ?? "" } : {}) });
