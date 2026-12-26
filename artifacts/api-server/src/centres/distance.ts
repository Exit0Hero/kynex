/**
 * THE PLACE TO PLUG DISTANCES IN. Today Kynex has no map positions for PIN codes, so there are no distances and the
 * search orders by same PIN code, then district, then city area.
 *
 * DO NOT use GeoNames' postal file (postal IN.zip) for this: checked on 26 Dec 2026, 51 of 85 Mumbai PIN codes, among
 * them Chembur and Powai, share one point, and so do nearly all of Bengaluru's and Thane's. Its kilometres would be
 * wrong. The file proposed is GeoNames' place list (export/dump/IN.zip, CC BY 4.0, credit required), which has a
 * position for each area.
 *
 * When that is approved and bundled, load it on the server and hand a lookup to usePositions(). Nothing else changes: centres are then ordered by
 * distance. A patient's PIN code is looked up in our own file and never sent to anyone.
 */
export type Position = { lat: number; lng: number };
export type PositionOf = (pin: string) => Position | undefined;

const NONE: PositionOf = () => undefined;
let positionOf: PositionOf = NONE;
export const usePositions = (lookup: PositionOf) => void (positionOf = lookup);
export const noPositions = () => void (positionOf = NONE);
/** Kilometres (and the credit line that goes with them) are shown only when this is true. */
export const positionsReady = () => positionOf !== NONE;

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
