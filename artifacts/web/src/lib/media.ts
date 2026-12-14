/** Exercise videos that are speaking right now, so Kynex AI can hold its microphone as it does for recorded lines. */
const talking = new Set<HTMLMediaElement>();

export function markTalking(el: HTMLMediaElement, on: boolean): void {
  if (on) talking.add(el);
  else talking.delete(el);
}

export const videoTalking = (): boolean => talking.size > 0;
