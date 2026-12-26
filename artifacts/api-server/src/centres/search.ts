import { directory, type Row } from "../places/pincodes.ts";
import { kmBetween, roughKm } from "./distance.ts";
import { CENTRES, CENTRES_HOURS, CENTRES_PHONE, REGIONS, type Centre, type RegionId } from "./list.ts";

/** How near a centre is, as far as Kynex honestly knows. Only "pin" and "km" may be called "closest to you". */
export type Near = { by: "km"; km: number } | { by: "pin" } | { by: "district" } | { by: "city" };
export type CentreCard = {
  id: string;
  name: string;
  city: string;
  region: RegionId;
  address: string;
  pin: string;
  mapsUrl: string;
  home: Near | null;
  work: Near | null;
  /** True for the one centre Kynex can truly say is closest to that PIN code. */
  closestToHome: boolean;
  closestToWork: boolean;
};
export type CentreSearch =
  /** Centres near them, best first. */
  | { found: "near"; regions: { id: RegionId; name: string; nameHi: string }[]; centres: CentreCard[] }
  /** A place we know, with no centre near it: the app-only journey. */
  | { found: "none" }
  /** Not enough to go on: ask for the PIN code. */
  | { found: "ask"; why: "unknown-pin" | "unknown-work-pin" | "unknown-place" | "several-places" };

/** From this far a centre still counts as near, once distances are known. */
const NEAR_KM = 40;
const order = { km: 0, pin: 0, district: 1, city: 2 } as const;

const tidy = (s: string) => s.trim().toLowerCase().replace(/[.,]/g, " ").replace(/\s+/g, " ").trim();

/** The directory by PIN code, built once: a search then reads a few rows, not 165,000. */
const indexes = new WeakMap<Row[], Map<string, Row[]>>();
function rowsAt(rows: Row[], pin: string): Row[] {
  let index = indexes.get(rows);
  if (!index) {
    index = new Map();
    for (const r of rows) {
      const here = index.get(r.pin);
      if (here) here.push(r);
      else index.set(r.pin, [r]);
    }
    indexes.set(rows, index);
  }
  return index.get(pin) ?? [];
}
const districtsOf = (rows: Row[], pin: string) => new Set(rowsAt(rows, pin).map((r) => `${r.districtKey}|${r.state.toLowerCase()}`));

/** The city area a district belongs to. The state is checked too: "East" or "Central" alone could be anywhere. */
function regionOfDistrict(district: string, state: string): RegionId | null {
  for (const [id, r] of Object.entries(REGIONS) as [RegionId, (typeof REGIONS)[RegionId]][])
    if (r.districts.includes(district) && r.state.includes(state)) return id;
  return null;
}
const regionsOfRows = (list: Row[]) => new Set(list.map((r) => regionOfDistrict(r.districtKey, r.state.toLowerCase())));

/** The centres' city area for a PIN code: by district, or by distance once positions are known. */
function regionOfPin(rows: Row[], pin: string): RegionId | null | undefined {
  const here = rowsAt(rows, pin);
  if (!here.length) return undefined;
  const byDistrict = [...regionsOfRows(here)].find((r) => r !== null);
  if (byDistrict) return byDistrict;
  const nearest = CENTRES.map((c) => ({ c, km: kmBetween(pin, c.pin) ?? Infinity })).sort((a, b) => a.km - b.km)[0]!;
  return nearest.km <= NEAR_KM ? nearest.c.region : null;
}

/** What was said or typed for "Where do you live?": a city, an area, or a suggestion that ends in its PIN code. */
function regionOfPlace(rows: Row[], place: string): RegionId | null | "unknown" | "several" {
  const said = tidy(place);
  const pin = /(?:^|\D)(\d{6})$/.exec(said)?.[1];
  if (pin) {
    const r = regionOfPin(rows, pin);
    if (r !== undefined) return r;
  }
  const city = (Object.keys(REGIONS) as RegionId[]).find((id) => REGIONS[id].names.includes(said));
  if (city) return city;
  // The name of a district or city is taken before an area of the same name in another state.
  for (const same of [rows.filter((r) => r.districtKey === said), rows.filter((r) => r.key === said)]) {
    if (!same.length) continue;
    const regions = [...regionsOfRows(same)];
    return regions.length === 1 ? regions[0]! : "several";
  }
  return "unknown";
}

function nearness(rows: Row[], from: { pin?: string; region: RegionId | null } | null, c: Centre): Near | null {
  if (!from) return null;
  if (from.pin) {
    const km = kmBetween(from.pin, c.pin);
    if (km !== null) return { by: "km", km: roughKm(km) };
    if (from.pin === c.pin) return { by: "pin" };
    const mine = districtsOf(rows, from.pin);
    if ([...districtsOf(rows, c.pin)].some((d) => mine.has(d))) return { by: "district" };
  }
  return from.region === c.region ? { by: "city" } : null;
}

const rank = (n: Near | null, exact: number | null) => (n ? order[n.by] * 1000 + (exact ?? 0) : Infinity);

/**
 * The centres for where someone lives (a city, an area or a PIN code) and, if they gave one, their work PIN code.
 * First the one closest to home, then the one closest to work, then the rest, nearest to either first.
 * Null when the PIN code directory is not on the server.
 */
export async function findCentres(q: { place?: string; pin?: string; workPin?: string }): Promise<CentreSearch | null> {
  const rows = await directory();
  if (!rows) return null;

  let home: { pin?: string; region: RegionId | null };
  if (q.pin) {
    const region = regionOfPin(rows, q.pin);
    if (region === undefined) return { found: "ask", why: "unknown-pin" };
    home = { pin: q.pin, region };
  } else {
    const region = regionOfPlace(rows, q.place ?? "");
    if (region === "unknown") return { found: "ask", why: "unknown-place" };
    if (region === "several") return { found: "ask", why: "several-places" };
    const pin = /(?:^|\D)(\d{6})\s*$/.exec(q.place ?? "")?.[1];
    home = { ...(pin && rowsAt(rows, pin).length ? { pin } : {}), region };
  }
  let work: { pin: string; region: RegionId | null } | null = null;
  if (q.workPin) {
    const region = regionOfPin(rows, q.workPin);
    if (region === undefined) return { found: "ask", why: "unknown-work-pin" };
    work = { pin: q.workPin, region };
  }

  const ids = [...new Set([home.region, work?.region ?? null])].filter((r): r is RegionId => r !== null);
  if (!ids.length) return { found: "none" };

  const scored = CENTRES.filter((c) => ids.includes(c.region)).map((c) => {
    const h = nearness(rows, home, c);
    const w = nearness(rows, work, c);
    const hr = rank(h, home.pin ? kmBetween(home.pin, c.pin) : null);
    const wr = rank(w, work ? kmBetween(work.pin, c.pin) : null);
    return { c, h, w, hr, wr, best: Math.min(hr, wr) };
  });
  const byName = (a: { c: Centre }, b: { c: Centre }) => a.c.name.localeCompare(b.c.name);
  /** The single closest one, only when it is really known: by distance, or alone in the same PIN code. */
  const closest = (key: "hr" | "wr", near: "h" | "w") => {
    const [first, second] = [...scored].sort((a, b) => a[key] - b[key] || byName(a, b));
    const n = first?.[near];
    return first && n && (n.by === "km" || n.by === "pin") && first[key] !== second?.[key] ? first : undefined;
  };
  const forHome = closest("hr", "h");
  const forWork = closest("wr", "w");
  scored.sort((a, b) => Number(b === forHome) - Number(a === forHome) || Number(b === forWork) - Number(a === forWork) || a.best - b.best || byName(a, b));

  return {
    found: "near",
    regions: ids.map((id) => ({ id, name: REGIONS[id].name, nameHi: REGIONS[id].nameHi })),
    centres: scored.map(({ c, h, w }, i) => ({ ...card(c), home: h, work: w, closestToHome: scored[i] === forHome, closestToWork: scored[i] === forWork })),
  };
}

const card = (c: Centre) => ({ id: c.id, name: c.name, city: c.city, region: c.region, address: c.address, pin: c.pin, mapsUrl: c.mapsUrl });

/** Every centre, city area by city area, for someone who only wants to look. */
export const allCentres = () => ({
  phone: CENTRES_PHONE,
  hours: CENTRES_HOURS,
  regions: (Object.keys(REGIONS) as RegionId[]).map((id) => ({
    id,
    name: REGIONS[id].name,
    nameHi: REGIONS[id].nameHi,
    centres: CENTRES.filter((c) => c.region === id).map(card),
  })),
});
