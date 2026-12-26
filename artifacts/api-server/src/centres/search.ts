import { directory, type Row } from "../places/pincodes.ts";
import { centreAt, DISTANCE_CREDIT, kmBetween, placeAt, roughKm, TOO_ALIKE_KM } from "./distance.ts";
import type { Position } from "./positions.ts";
import { CENTRES, CENTRES_HOURS, CENTRES_PHONE, REGIONS, type Centre, type RegionId } from "./list.ts";
import { readPlace, regionOfDistrict, rowsAt, type Option } from "./place.ts";

/** How near a centre is, as far as Kynex honestly knows. Only "pin" and "km" may be called "closest to you". */
export type Near = { by: "km"; km: number } | { by: "pin" } | { by: "district" } | { by: "city" };
export type CentreCard = ReturnType<typeof card> & {
  near: Near;
  /** True for the one centre Kynex can truly say is the closest. */
  closest: boolean;
};
/** The place as understood, to show back. `sure` is false when it was matched only by its sound. */
export type PlaceShown = { label: string; pin: string | null; cityOnly: boolean; sure: boolean };
export type CentreSearch =
  /** Centres near them, best first. */
  | { found: "near"; place: PlaceShown; region: { id: RegionId; name: string; nameHi: string }; centres: CentreCard[] }
  /** A place we know, with no centre near it: the app-only journey. */
  | { found: "none"; place: PlaceShown }
  /** Not enough to go on. `options`: the same name in several places, to choose from. */
  | { found: "ask"; why: "unknown-pin" | "unknown-place" | "several-places"; options: Option[] };

const order = { km: 0, pin: 0, district: 1, city: 2 } as const;

const districtsOf = (rows: Row[], pin: string) => new Set(rowsAt(rows, pin).map((r) => `${r.districtKey}|${r.state.toLowerCase()}`));

/** The centres' city area for a PIN code, by its district. Undefined when there is no such PIN code. */
function regionOfPin(rows: Row[], pin: string): RegionId | null | undefined {
  const here = rowsAt(rows, pin);
  if (!here.length) return undefined;
  return here.map((r) => regionOfDistrict(r.districtKey, r.state.toLowerCase())).find((r) => r !== null) ?? null;
}

function nearness(rows: Row[], pin: string | undefined, km: number | null, c: Centre): Near {
  if (km !== null) return { by: "km", km: roughKm(km) };
  if (pin) {
    if (pin === c.pin) return { by: "pin" };
    const mine = districtsOf(rows, pin);
    if ([...districtsOf(rows, c.pin)].some((d) => mine.has(d))) return { by: "district" };
  }
  return { by: "city" };
}

/** A centre's own area named by the patient ("Powai") is where that centre is. */
const at = (told: { pin?: string; area?: string; centre?: string }): Position | undefined => (told.centre ? centreAt(told.centre) : placeAt(told));

/**
 * The centres near a place, nearest first: a PIN code, an area, a city, or a sentence with one of them in it.
 * Null when the PIN code directory is not on the server.
 */
export async function findCentres(place: string): Promise<CentreSearch | null> {
  const rows = await directory();
  if (!rows) return null;
  const told = readPlace(rows, place, (pin) => regionOfPin(rows, pin));
  if (told.at === "unknown") return { found: "ask", why: told.pin ? "unknown-pin" : "unknown-place", options: [] };
  if (told.at === "several") return { found: "ask", why: "several-places", options: told.options };
  const shown: PlaceShown = { label: told.label, pin: told.pin ?? null, cityOnly: told.cityOnly, sure: told.sure };
  const region = told.region;
  if (!region) return { found: "none", place: shown };

  const from = at(told);
  const scored = CENTRES.filter((c) => c.region === region).map((c) => {
    const km = kmBetween(from, centreAt(c.id));
    const near = nearness(rows, told.pin, km, c);
    return { c, near, km, rank: order[near.by] * 1000 + (km ?? 0) };
  });
  scored.sort((a, b) => a.rank - b.rank || a.c.name.localeCompare(b.c.name));
  // The single closest one, only when it is really known: alone in the same PIN code or area, or nearest by a clear
  // distance with every centre of the city measured.
  const [first, second] = scored;
  const own = !!first && (first.near.by === "pin" || first.c.id === told.centre) && second?.near.by !== "pin";
  const known = !!first && (own || (first.km !== null && scored.every((x) => x.km !== null) && (!second || second.km! - first.km >= TOO_ALIKE_KM)));
  return {
    found: "near",
    place: shown,
    region: { id: region, name: REGIONS[region].name, nameHi: REGIONS[region].nameHi },
    centres: scored.map(({ c, near }, i) => ({ ...card(c), near, closest: known && i === 0 })),
  };
}

export const card = (c: Centre) => ({ id: c.id, name: c.name, nameHi: c.nameHi, city: c.city, region: c.region, address: c.address, pin: c.pin, mapsUrl: c.mapsUrl });
export const centreById = (id: string | null | undefined) => CENTRES.find((c) => c.id === id) ?? null;

/** Every centre, city area by city area, for someone who only wants to look. */
export const allCentres = () => ({
  phone: CENTRES_PHONE,
  hours: CENTRES_HOURS,
  /** Shown wherever kilometres are: the positions come from GeoNames (CC BY 4.0). */
  credit: DISTANCE_CREDIT,
  regions: (Object.keys(REGIONS) as RegionId[]).map((id) => ({
    id,
    name: REGIONS[id].name,
    nameHi: REGIONS[id].nameHi,
    centres: CENTRES.filter((c) => c.region === id).map(card),
  })),
});
