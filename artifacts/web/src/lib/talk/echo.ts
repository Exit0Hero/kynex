/**
 * Keeps the assistant from hearing itself (found on the project head's iPhone, 12 Dec 2026).
 *
 * The app plays the assistant's voice through the loudspeaker while the microphone is open. Android phones and
 * computers remove that sound from the microphone; an iPhone does not when a web page plays it, so the assistant
 * heard its own questions, took them as the patient's answers, interrupted itself and asked again.
 * With earphones there is nothing to hear, so the patient can talk over it as usual.
 */

/** A microphone that belongs to earphones or a headset (from the name the browser gives it). */
export function isHeadsetMic(label: string): boolean {
  // Android calls the phone's own ear speaker "Headset earpiece".
  if (/earpiece|speakerphone/i.test(label)) return false;
  return /airpod|ear ?pod|ear ?bud|buds|earphone|headphone|head ?set|bluetooth|hands.?free|beats|\b(bose|jabra|boat|jbl|sennheiser)\b/i.test(label);
}

/** iPhone or iPad (an iPad says it is a Mac, but has a touch screen). */
export function isApplePhone(ua: string, touchPoints: number): boolean {
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && touchPoints > 1);
}

/** After its last sound, keep the microphone closed this much longer: the sound is still in the room. */
export const TAIL_MS = 600;
/** Where echo is already removed, someone clearly talking over the assistant still gets through. */
export const TALK_OVER_LEVEL = 0.09;
export const TALK_OVER_BLOCKS = 3;

export type EchoMode = "open" | "talk-over" | "closed";

export function echoMode(micLabel: string, applePhone: boolean): EchoMode {
  if (isHeadsetMic(micLabel)) return "open";
  return applePhone ? "closed" : "talk-over";
}

/** Decides, for each block of microphone sound, whether the voice service may hear it. */
export class EchoGuard {
  private loud = 0;
  private through = false;
  mode: EchoMode;
  constructor(mode: EchoMode = "closed") {
    this.mode = mode;
  }

  /** `speaking`: the assistant is talking, or stopped less than TAIL_MS ago. `level`: how loud this block is, 0 to 1. */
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

/** What was "heard" is only a piece of what the assistant has just said: its own echo, not the patient. */
export function isEcho(heard: string, said: string): boolean {
  const h = words(heard);
  const s = words(said);
  // One or two words ("no", "to ten") can be a real answer, so they are never thrown away.
  if (h.length < 3 || h.length > s.length) return false;
  return ` ${s.join(" ")} `.includes(` ${h.join(" ")} `);
}
