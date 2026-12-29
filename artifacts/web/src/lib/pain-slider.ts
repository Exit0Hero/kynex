/**
 * Where the thumb of the pain slider ends when the finger lifts.
 *
 * Phones differ: some move a slider when its line is touched, some only when the thumb itself is dragged. So the page
 * works it out once more from where the finger was. If that is on the thumb already, the number stays as it is.
 */
export const THUMB = 48;

export function liftValue(x: number, left: number, width: number, current: number, max = 10): number {
  const travel = width - THUMB;
  if (travel <= 0) return current;
  const step = travel / max;
  const thumb = left + THUMB / 2 + current * step;
  if (Math.abs(x - thumb) <= THUMB / 2) return current;
  return Math.max(0, Math.min(max, Math.round((x - left - THUMB / 2) / step)));
}

/** These keys do nothing on a slider that already rests at 0, so for an unanswered one they mean "0". */
export const isZeroKey = (key: string) => ["Home", "ArrowLeft", "ArrowDown", "PageDown"].includes(key);
