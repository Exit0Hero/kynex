import { AREA_AT, CENTRE_AT, PIN_AT, type Position } from "./positions.ts";

/**
 * HOW FAR A CENTRE IS, from our own small table of positions (positions.ts, made from GeoNames, CC BY 4.0). Looked up on
 * our server: a patient's PIN code is never sent to anyone. A place or a centre that is not in the table has no
 * distance, and nothing is guessed in its place.
 */
export const DISTANCE_CREDIT = "Distances use place data from GeoNames (geonames.org), CC BY 4.0.";

/** Where a patient's place is: the area by name when it is a well-known one, else the PIN code. */
export const placeAt = (place: { area?: string; pin?: string }): Position | undefined => (place.area ? AREA_AT.get(place.area) : undefined) ?? (place.pin ? PIN_AT.get(place.pin) : undefined);
export const centreAt = (id: string): Position | undefined => CENTRE_AT[id];

/** Straight-line kilometres, or null when either end is not known. */
export function kmBetween(p: Position | undefined, q: Position | undefined): number | null {
  if (!p || !q) return null;
  const rad = Math.PI / 180;
  const h = Math.sin(((q.lat - p.lat) * rad) / 2) ** 2 + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin(((q.lng - p.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Never more exact than we know: areas are wide, so whole kilometres, and nothing under 2. */
export const roughKm = (km: number) => Math.max(2, Math.round(km));
/** Two centres less than this apart in distance are too alike for Kynex to call one of them the closest. */
export const TOO_ALIKE_KM = 1;
