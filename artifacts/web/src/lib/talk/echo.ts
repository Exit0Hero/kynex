/** Keep the assistant's speaker audio from being sent back through the open microphone. */
export function isHeadsetMic(label: string): boolean {
  if (/earpiece|speakerphone/i.test(label)) return false;
  return /airpod|ear ?pod|ear ?bud|buds|earphone|headphone|head ?set|bluetooth|hands.?free|beats|\b(bose|jabra|boat|jbl|sennheiser)\b/i.test(label);
}

export function isApplePhone(ua: string, touchPoints: number): boolean {
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touchPoints > 1);
}

export const TAIL_MS = 600;
export const TALK_OVER_LEVEL = 0.09;
export const TALK_OVER_BLOCKS = 3;
export type EchoMode = "open" | "talk-over" | "closed";

export function echoMode(micLabel: string, applePhone: boolean): EchoMode {
  if (isHeadsetMic(micLabel)) return "open";
  return applePhone ? "closed" : "talk-over";
}

export class EchoGuard {
  private loud = 0;
  private through = false;
  mode: EchoMode;

  constructor(mode: EchoMode = "closed") {
    this.mode = mode;
  }

  allow(speaking: boolean, level: number): boolean {
    if (!speaking || this.mode === "open") {
      this.loud = 0;
      this.through = false;
      return true;
    }
    if (this.mode === "closed") return false;
    this.loud = level >= TALK_OVER_LEVEL ? this.loud + 1 : 0;
    if (this.loud >= TALK_OVER_BLOCKS) this.through = true;
    return this.through;
  }
}

const words = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);

/** Ignore longer transcriptions that match what Kynex just said; keep short real answers such as "no". */
export function isEcho(heard: string, said: string): boolean {
  const h = words(heard);
  const s = words(said);
  if (h.length < 3 || h.length > s.length) return false;
  return ` ${s.join(" ")} `.includes(` ${h.join(" ")} `);
}
