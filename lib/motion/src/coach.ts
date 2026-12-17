/**
 * Decides what the voice coach says and when, so it never talks over itself or nags.
 * It turns tracker events into short spoken lines; the app plays them with whatever
 * voice it has. Sounds (beeps and chimes) are the app's job: see `soundFor`.
 *
 * Rules (from the 23 Nov 2026 phone tests: the coach talked too much):
 * - Nothing is spoken DURING a rep. A form problem only plays the short form sound.
 * - After each counted rep, its number, said AT ONCE (5 Dec 2026: the number replaced the rep
 *   beep). Numbers don't wait in the line below: the app takes them with `takeCount()` and says
 *   them straight away, cutting short whatever is playing, so the count keeps up with the reps.
 * - Then at most one more line: the correction if the rep had a problem ("Keep your elbow
 *   straight"), or "Not complete" with the reason for a rep that doesn't count. Then it stays
 *   quiet so the patient can adjust.
 * - Other lines are never cut off by each other: a new line waits until the current one has finished.
 * - Only one line waits at a time. A more important line replaces a less important one.
 *   Order: milestone (set done, begin) > count > setup (get back into position).
 * - Setup reminders: at most one every 10 s.
 * - A number is only announced once (alternating exercises count a rep when both sides are done).
 */
import { bodyPartNames } from "./explain.ts";
import { HOLD_CUE, type TrackerEvent } from "./tracker.ts";
import type { FaultRule, LocalisedText } from "./types.ts";

export type CueKind = "milestone" | "count" | "setup" | "tip";
/** The sounds a session can play, each with one meaning. */
export type Sound = "in" | "out" | "form" | "rep" | "redo" | "reset" | "done";

export interface Cue {
  kind: CueKind;
  text: LocalisedText;
  /** When the cue was offered (ms). */
  at: number;
}

export interface CoachOptions {
  tipGapMs?: number;
  sameTipGapMs?: number;
  setupGapMs?: number;
  tipMaxWaitMs?: number;
}

const RANK: Record<CueKind, number> = { milestone: 3, count: 2, setup: 1, tip: 0 };
/** A line after a rep (correction, "Not complete") not spoken within this long is dropped. */
const COUNT_MAX_WAIT_MS = 2500;

const t = (en: string, hi: string): LocalisedText => ({ en, hi });

export class VoiceCoach {
  private pending: Cue | null = null;
  private lastTipAt = -Infinity;
  private lastSetupAt = -Infinity;
  private lastSaid = new Map<string, number>();
  private lastCount = 0;
  private count: number | null = null;
  private readonly o: Required<CoachOptions>;

  constructor(options: CoachOptions = {}) {
    this.o = { tipGapMs: 8000, sameTipGapMs: 20000, setupGapMs: 10000, tipMaxWaitMs: 1500, ...options };
  }

  /** Offer a line. Returns false when the rules drop it straight away. */
  offer(kind: CueKind, text: LocalisedText, now: number): boolean {
    if (kind === "tip") {
      if (now - this.lastTipAt < this.o.tipGapMs) return false;
      if (now - (this.lastSaid.get(text.en) ?? -Infinity) < this.o.sameTipGapMs) return false;
    }
    if (kind === "setup" && now - this.lastSetupAt < this.o.setupGapMs) return false;
    if (this.pending && RANK[this.pending.kind] > RANK[kind]) return false;
    this.pending = { kind, text, at: now };
    return true;
  }

  /**
   * Call on every frame. Returns the line to speak now, or null. `speaking` says whether
   * the voice is still busy with the previous line.
   */
  take(now: number, speaking: boolean): Cue | null {
    const cue = this.pending;
    if (!cue || speaking) return null;
    this.pending = null;
    if (cue.kind === "tip" && now - cue.at > this.o.tipMaxWaitMs) return null;
    // A line about a rep said late (after a longer line) is confusing: drop it.
    if (cue.kind === "count" && now - cue.at > COUNT_MAX_WAIT_MS) return null;
    if (cue.kind === "tip") this.lastTipAt = now;
    if (cue.kind === "setup") this.lastSetupAt = now;
    this.lastSaid.set(cue.text.en, now);
    return cue;
  }

  /** The rep number to say now (once per counted rep), or null. The app says it at once. */
  takeCount(): number | null {
    const n = this.count;
    this.count = null;
    return n;
  }

  /** Forget everything waiting (e.g. when the camera stops). */
  clear(): void {
    this.pending = null;
    this.count = null;
    this.lastCount = 0;
  }

  /**
   * Turn tracker events into offers. `count` is the number to announce after a rep
   * (the caller knows how reps map to the set, e.g. alternating sides).
   */
  hear(events: TrackerEvent[], now: number, count: () => number, faults: FaultRule[] = []): void {
    const cueOf = (ids: string[]) => faults.find((f) => f.id === ids[0])?.cue ?? null;
    for (const e of events) {
      switch (e.type) {
        case "rep": {
          const n = count();
          if (n <= this.lastCount) break;
          this.lastCount = n;
          // The number is said at once (see takeCount); a correction, if the rep had a problem, follows it.
          this.count = n;
          const fix = cueOf(e.rep.faults);
          // A rep that counts, with one small tip after it (gentle wording; the lead-in and each tip are Fola clips).
          if (fix) this.offer("count", t(`That one counts. One small tip: ${fix.en}`, `यह गिना गया। एक छोटी सी बात: ${fix.hi}`), now);
          // A counted rep that fell short of the whole range (18 Dec 2026, "near-misses: yes"): said kindly when there is no tip.
          else if (e.rep.shortOfRange) this.offer("count", t("That one didn't go all the way, but I've counted it.", "यह पूरा तो नहीं गया, पर मैंने इसे गिन लिया है।"), now);
          break;
        }
        case "partial": {
          // Not counted: said kindly (17-18 Dec 2026 gentle wording; Fola clips gentle.stay_up and gentle.nearly_there).
          // Form is a note on a rep that counts, never a reason a rep did not, so no fault tip is said here.
          const line =
            e.cue === HOLD_CUE
              ? t("Stay up there for a moment, you're doing well.", "ऊपर एक पल रुकिए, आप अच्छा कर रहे हैं।")
              : t("Nearly there. A little further, if it feels comfortable.", "बस थोड़ा सा और। आराम से जितना हो सके, थोड़ा और आगे जाइए।");
          // The same reason again soon after: the "redo" sound is enough, don't repeat the sentence.
          if (now - (this.lastSaid.get(line.en) ?? -Infinity) < this.o.sameTipGapMs) break;
          this.offer("count", line, now);
          break;
        }
        case "hold-complete":
          this.offer("milestone", t("Hold complete. Well done.", "होल्ड पूरा। बहुत बढ़िया।"), now);
          break;
        case "placement":
          this.offer(
            e.ok ? "milestone" : "setup",
            e.ok ? t("That's perfect. Begin whenever you're ready.", "बहुत बढ़िया। जब आप तैयार हों, शुरू कीजिए।") : t("Let's get you back into place, take your time.", "चलिए, आराम से अपनी पोज़िशन में आ जाइए।"),
            now,
          );
          break;
        case "baseline-retry":
          this.offer("setup", t("Stay just as you are for a moment, please.", "एक पल ऐसे ही रुकिए, हिलिए मत।"), now);
          break;
        case "visibility":
          if (!e.ok) {
            const en = bodyPartNames(e.missing, "en");
            const hi = bodyPartNames(e.missing, "hi");
            this.offer(
              "setup",
              en
                ? t(`I can't quite see your ${en}. Could you step back a little?`, hi === "सिर" ? "मुझे आपका सिर ठीक से नहीं दिख रहा। क्या आप थोड़ा पीछे आ सकते हैं?" : `मुझे आपके ${hi} ठीक से नहीं दिख रहे। क्या आप थोड़ा पीछे आ सकते हैं?`)
                : t("I can't see all of you yet. Could you move back a little?", "आप अभी पूरे नहीं दिख रहे। क्या थोड़ा पीछे आ सकते हैं?"),
              now,
            );
          }
          break;
        case "view":
          if (!e.ok) {
            this.offer(
              "setup",
              e.want === "side"
                ? t("Could you turn a little sideways to the camera?", "क्या आप थोड़ा साइड में घूम सकते हैं?")
                : t("Could you face the camera, please?", "क्या आप कैमरे की तरफ़ मुँह कर सकते हैं?"),
              now,
            );
          }
          break;
        // "fault": no words during the rep; the app plays the form sound.
      }
    }
  }

  /** The sound to play for an event (the app maps these to its chosen chimes). */
  static soundFor(e: TrackerEvent): Sound | null {
    switch (e.type) {
      case "placement":
        return e.ok ? "in" : "out";
      case "fault":
        return "form";
      case "rep":
        return "rep";
      case "partial":
        return "redo";
      case "hold-complete":
        return "done";
      default:
        return null;
    }
  }
}
