import type { PoseFrame } from "@kynex/motion-experimental";
import { observedPoint } from "./camera-continuity.ts";

const distal = [15, 16, 27, 28] as const;

/** Drawing only. Limit trailing at high-confidence wrists and ankles using
 * the checked observation from the same exposure. No gap fill or extrapolation.
 * Never write back to either the filter state or the measurement stream. */
export function limitDisplayTrail(display: PoseFrame, checked: PoseFrame, native: PoseFrame): PoseFrame {
  if (display.t !== checked.t || native.t !== checked.t || !Number.isFinite(checked.t) ||
      display.aspect !== checked.aspect || native.aspect !== checked.aspect ||
      !Number.isFinite(checked.aspect) || checked.aspect <= 0) return display;
  let image: PoseFrame["image"] | undefined;
  for (const i of distal) {
    const d = display.image[i], p = checked.image[i], n = native.image[i];
    if (!d || !p || !n || !observedPoint(d) || !observedPoint(p) || !observedPoint(n) ||
        !((n.visibility ?? 0) >= .8 && (p.visibility ?? 0) >= .8 && (d.visibility ?? 0) >= .8) ||
        n.x !== p.x || n.y !== p.y || display.suspect?.includes(i) ||
        checked.suspect?.includes(i) || native.suspect?.includes(i)) continue;
    const dx = d.x - p.x, dy = d.y - p.y;
    const distance = Math.hypot(dx * checked.aspect, dy);
    if (distance <= .01) continue;
    image ??= display.image.slice();
    const factor = .01 / distance;
    image[i] = { ...d, x: p.x + dx * factor, y: p.y + dy * factor };
  }
  return image ? { ...display, image } : display;
}
