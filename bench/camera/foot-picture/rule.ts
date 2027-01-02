/**
 * Is the whole foot in the picture? Attempt 1, frozen 2 Jan 2027 (bench/results/2027-01-02-foot-picture/CRITERIA.md). Bench only; the app does not use it.
 * Evidence is the person outline the pose model can return, not its foot points: points are moved back inside the picture when a foot is cut off.
 * A whole foot has floor below it: the lowest rows next to the foot hold no person, and the outline begins just above them.
 */
export interface FootOutline { /** Outline width per picture row next to this foot, bottom row first, as a share of the shin's length. */ rows: number[]; /** Shin length as a share of the picture height. */ shin: number }
export const FLOOR = 0.005, EMPTY = 0.03, FOOT_WIDTH = 0.1, BELOW_ANKLE = 0.05;
export function wholeFoot(f: FootOutline, height: number, ankleY: number): boolean {
  const need = Math.max(2, Math.ceil(FLOOR * height));
  if (f.rows.length <= need || f.rows.slice(0, need).some((w) => w > EMPTY)) return false; // the person touches the bottom edge
  const first = f.rows.findIndex((w) => w > EMPTY), solid = f.rows.findIndex((w) => w >= FOOT_WIDTH);
  if (first < 0 || solid < 0) return false; // no foot found near the bottom: not proof of anything
  return 1 - first / height >= ankleY + BELOW_ANKLE * f.shin; // what was found reaches below the ankle, so it is a foot and not a faded leg
}
