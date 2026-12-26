/**
 * THE PLACE TO PLUG DISTANCES IN. Today Kynex has no map positions for PIN codes, so there are no distances and the
 * search orders by same PIN code, then district, then city area.
 *
 * When a positions file is approved and bundled (proposed: GeoNames India postal codes, CC BY 4.0, credit required),
 * load it on the server and hand a lookup to usePositions(). Nothing else changes: centres are then ordered by
 * distance. A patient's PIN code is looked up in our own file and never sent to anyone.
 */
export type Position = { lat: number; lng: number };
export type PositionOf = (pin: string) => Position | undefined;

let positionOf: PositionOf = () => undefined;
export const usePositions = (lookup: PositionOf) => void (positionOf = lookup);
export const noPositions = () => void (positionOf = () => undefined);

/** Straight-line kilometres between two PIN code areas, or null when either is not known. */
export function kmBetween(a: string, b: string): number | null {
  const p = positionOf(a);
  const q = positionOf(b);
  if (!p || !q) return null;
  const rad = Math.PI / 180;
  const h = Math.sin(((q.lat - p.lat) * rad) / 2) ** 2 + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin(((q.lng - p.lng) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Never more exact than we know: PIN code areas are wide, so whole kilometres, and nothing under 2. */
export const roughKm = (km: number) => Math.max(2, Math.round(km));
