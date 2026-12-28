/**
 * Decides what the voice coach says and when, so it never talks over itself or nags.
 * It turns tracker events into short spoken lines; the app plays them with whatever
 * voice it has. Sounds (beeps and chimes) are the app's job: see `soundFor`.
 *
 * Rules (from the 23 Nov 2026 phone tests: the coach talked too much):
 * - Nothing is spoken DURING a rep. A form problem only plays the short form sound.
 * - After each counted rep, its number, said AT ONCE (as in the original engine since 5 Dec 2026,
 *   when the number replaced the rep beep): the app takes it with `takeCount()` and says it
 *   straight away, so the count keeps up with the reps. Brought over on 10 Dec 2026 when this
 *   engine was merged into the main app, so both engines count aloud the same way.
 * - Then at most one more line: the correction if the rep had a problem ("Keep your elbow
 *   straight"), or "Not complete" with the reason for a rep that doesn't count. Then it stays
 *   quiet so the patient can adjust.
 * - Nothing is ever cut off: a new line waits until the current one has finished.
 * - Only one line waits at a time. A more important line replaces a less important one.
 *   Order: milestone (set done, begin) > count > setup (get back into position).
 * - Setup reminders: at most one every 10 s.
 * - A number is only announced once (alternating exercises count a rep when both sides are done).
 * - D-FB-1 (experimental, 7 Dec 2026): framing and tracking-loss guidance (`framing`) comes before technique feedback.
 *   It clears a waiting technique line and holds technique lines (form corrections, "Not complete", tips) until the
 *   person is in place again (`framingRestored`). A changed framing line is not held back by the 10 s setup gap.
 * - D-DIAG-1: `trace` (diagnostics) reports every line as generated, queued, suppressed (with the reason) or taken.
 */
import { bodyPartNames } from "./explain.ts";
import { placeText, framingText } from "./framing.ts";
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
  /** Movement-technique feedback (a form correction, "Not complete", a tip); held while the person is out of place. */
  technique?: boolean;
  /** Framing or tracking-loss guidance (D-FB-1). */
  framing?: boolean;
}

/** One step in a line's life, for diagnostics (D-DIAG-1). "taken" = handed to the app to speak. */
export interface SpeechTrace {
  stage: "generated" | "queued" | "suppressed" | "taken";
  kind: CueKind;
  text: string;
  reason?: string;
}

/** What made the person out of place (D-FB-1). */
export type OutOfPlace = "placement" | "visibility" | "tracking";

export interface CoachOptions {
  tipGapMs?: number;
  sameTipGapMs?: number;
  setupGapMs?: number;
  tipMaxWaitMs?: number;
  /** Diagnostics only: called for every line generated, queued, suppressed or taken. */
  trace?: (e: SpeechTrace) => void;
}

const RANK: Record<CueKind, number> = { milestone: 3, count: 2, setup: 1, tip: 0 };
/** A count line not spoken within this long is dropped. */
const COUNT_MAX_WAIT_MS = 2500;
/** "That one didn't go all the way" is said at most this often in a set, always with a tip (the project head, 28 Dec 2026). */
export const NEAR_MISS_PER_SET = 2;
/** Each form tip ("That one counts. One small tip: ...") is said at most this often in a set; the rep is still counted and noted. */
export const TIP_PER_SET = 2;

const t = (en: string, hi: string): LocalisedText => ({ en, hi });

/** "Didn't go all the way" (18 Dec 2026) and, after it, what to do about it (28 Dec 2026). */
export const NEAR_MISS = t("That one didn't go all the way, but I've counted it.", "यह पूरा तो नहीं गया, पर मैंने इसे गिन लिया है।");
export const NEAR_MISS_TIP = t("If it feels comfortable, go as far as your first one.", "आराम से हो सके तो पहले वाले जितना जाइए।");
/** First-rep range (28 Dec 2026). The words never say "baseline" and never press anyone to go further. */
export const RANGE_FIRST = t(
  "This first one is to learn your range of motion. Go only as far as feels comfortable.",
  "यह पहला वाला आपकी रेंज समझने के लिए है। जितना आराम से हो सके, उतना ही कीजिए।",
);
export const RANGE_OTHER_SIDE = t("Got it. Now the other side.", "ठीक है। अब दूसरी साइड।");
export const RANGE_NOW_COUNT = t("Got it. Now let's count.", "ठीक है। अब गिनती शुरू करते हैं।");
export const RANGE_AGAIN = t("Let's try that once more. Go only as far as feels comfortable.", "एक बार फिर कीजिए। जितना आराम से हो सके, उतना ही कीजिए।");

/**
 * Lines written but not recorded yet, by their English text (D-074: a line with no Fola clip is silent). The coach does
 * not choose these: it says the earlier line, or nothing, and the screen shows the words. Take a line off this list when
 * its clip is on main: the web test lib/cue-voice.test.ts fails while the list and the recorded clips disagree, in
 * either direction.
 */
export const AWAITING_CLIPS: ReadonlySet<string> = new Set([
  NEAR_MISS_TIP.en,
  RANGE_FIRST.en,
  RANGE_OTHER_SIDE.en,
  RANGE_NOW_COUNT.en,
  RANGE_AGAIN.en,
  "Try placing your hands at shoulder height",
  "Try placing both hands at the same height",
  "Try keeping your body in one straight line",
  "You're a little far from the phone. Could you come a little closer?",
]);
const recorded = (line: LocalisedText): boolean => !AWAITING_CLIPS.has(line.en);

export class VoiceCoach {
  private pending: Cue | null = null;
  private lastTipAt = -Infinity;
  private lastSetupAt = -Infinity;
  private lastSaid = new Map<string, number>();
  private lastCount = 0;
  /** How many times "didn't go all the way" has been said in this set (at most NEAR_MISS_PER_SET). */
  private nearMisses = 0;
  /** How many times each form tip has been said in this set (each at most TIP_PER_SET). */
  private tipsSaid = new Map<string, number>();
  /** D-FB-1: why the person is out of place (placement, visibility, tracking); technique lines are held while any. */
  private causes = new Set<OutOfPlace>();
  /** The rep number waiting to be said at once (see takeCount). */
  private count: number | null = null;
  private get outOfPlace() {
    return this.causes.size > 0;
  }
  /** D-FB-1: true while framing or tracking is lost; the app then skips form replays and form cues. */
  get heldForFraming(): boolean {
    return this.outOfPlace;
  }
  private readonly o: Required<Omit<CoachOptions, "trace">> & Pick<CoachOptions, "trace">;

  constructor(options: CoachOptions = {}) {
    this.o = { tipGapMs: 8000, sameTipGapMs: 20000, setupGapMs: 10000, tipMaxWaitMs: 1500, ...options };
  }

  private lastLog = "";
  private log(stage: SpeechTrace["stage"], kind: CueKind, text: LocalisedText, reason?: string) {
    if (!this.o.trace) return;
    // The same line offered on every frame (e.g. while nobody is in view) is traced once until something else happens.
    const key = `${stage}|${kind}|${text.en}|${reason ?? ""}`;
    const sameLine = (k: string) => k.split("|").slice(1, 3).join("|") === `${kind}|${text.en}` && !k.startsWith("taken|");
    if (stage !== "taken" && (key === this.lastLog || (stage === "generated" && sameLine(this.lastLog)))) return;
    this.lastLog = key;
    this.o.trace({ stage, kind, text: text.en, ...(reason ? { reason } : {}) });
  }

  /** Offer a line. Returns false when the rules drop it straight away. `technique`: see Cue. */
  offer(kind: CueKind, text: LocalisedText, now: number, technique = kind === "tip"): boolean {
    this.log("generated", kind, text);
    const drop = (reason: string) => (this.log("suppressed", kind, text, reason), false);
    if (technique && this.outOfPlace) return drop("out of place");
    if (kind === "tip") {
      if (now - this.lastTipAt < this.o.tipGapMs) return drop("tip gap");
      if (now - (this.lastSaid.get(text.en) ?? -Infinity) < this.o.sameTipGapMs) return drop("same tip recently");
    }
    if (kind === "setup" && now - this.lastSetupAt < this.o.setupGapMs) return drop("setup gap");
    if (this.pending?.framing && kind !== "milestone") return drop("framing line waiting");
    if (this.pending && RANK[this.pending.kind] > RANK[kind]) return drop(`outranked by waiting ${this.pending.kind}`);
    if (this.pending) this.log("suppressed", this.pending.kind, this.pending.text, `replaced by ${kind}`);
    this.pending = { kind, text, at: now, ...(technique ? { technique } : {}) };
    this.log("queued", kind, text);
    return true;
  }

  /**
   * D-FB-1: framing or tracking-loss guidance. Clears whatever is waiting (a technique line or a stale count), holds
   * technique lines until `framingRestored`, and is not held back by the setup gap unless it repeats the last line.
   */
  framing(text: LocalisedText, now: number, cause: OutOfPlace = "placement"): boolean {
    this.causes.add(cause);
    this.log("generated", "setup", text);
    const said = this.lastSaid.get(text.en);
    if (said !== undefined && now - said < this.o.setupGapMs) return (this.log("suppressed", "setup", text, "same framing line recently"), false);
    if (this.pending?.framing && this.pending.text.en === text.en) return (this.log("suppressed", "setup", text, "already waiting"), false);
    if (this.pending) this.log("suppressed", this.pending.kind, this.pending.text, "cleared: out of place");
    this.pending = { kind: "setup", text, at: now, framing: true };
    this.log("queued", "setup", text);
    return true;
  }

  /** D-FB-1: back in place; technique lines may be spoken again. */
  framingRestored(cause: OutOfPlace = "placement"): void {
    this.causes.delete(cause);
    if (this.pending?.framing && !this.outOfPlace) {
      this.log("suppressed", "setup", this.pending.text, "back in place before it was said");
      this.pending = null;
    }
  }

  /**
   * Call on every frame. Returns the line to speak now, or null. `speaking` says whether
   * the voice is still busy with the previous line.
   */
  take(now: number, speaking: boolean): Cue | null {
    const cue = this.pending;
    if (!cue || speaking) return null;
    this.pending = null;
    if (cue.kind === "tip" && now - cue.at > this.o.tipMaxWaitMs) return (this.log("suppressed", cue.kind, cue.text, "waited too long"), null);
    // A rep number said late (after a longer line) is confusing: drop it.
    if (cue.kind === "count" && now - cue.at > COUNT_MAX_WAIT_MS) return (this.log("suppressed", cue.kind, cue.text, "waited too long"), null);
    if (cue.kind === "tip") this.lastTipAt = now;
    if (cue.kind === "setup") this.lastSetupAt = now;
    this.lastSaid.set(cue.text.en, now);
    this.log("taken", cue.kind, cue.text);
    return cue;
  }

  /** The rep number to say now (once per counted rep), or null. The app says it at once. */
  takeCount(): number | null {
    const n = this.count;
    this.count = null;
    return n;
  }

  /** A new set: the "at most twice a set" allowances start again. */
  private newSet(): void {
    this.nearMisses = 0;
    this.tipsSaid.clear();
  }

  /** Forget everything waiting (e.g. when the camera stops). */
  clear(): void {
    if (this.pending) this.log("suppressed", this.pending.kind, this.pending.text, "cleared");
    this.pending = null;
    this.lastCount = 0;
    this.newSet();
    this.count = null;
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
          if (n === 1) this.newSet(); // a new set starts its own allowance
          if (n <= this.lastCount) break;
          this.lastCount = n;
          // The number is said at once (see takeCount); a correction, if the rep had a problem, follows it.
          this.count = n;
          const fix = cueOf(e.rep.faults);
          // A rep that counts, with one small tip after it (gentle wording; the lead-in and each tip are Fola clips).
          if (fix) {
            const said = this.tipsSaid.get(fix.en) ?? 0;
            if (recorded(fix) && said < TIP_PER_SET && this.offer("count", t(`That one counts. One small tip: ${fix.en}`, `यह गिना गया। एक छोटी सी बात: ${fix.hi}`), now, true)) this.tipsSaid.set(fix.en, said + 1);
          }
          // A counted rep that fell short of the whole range (18 Dec 2026, "near-misses: yes"): said kindly when there is no tip.
          // 28 Dec 2026: at most twice in a set, with what to do about it (never pressing anyone to go further).
          else if (!fix && e.rep.shortOfRange && this.nearMisses < NEAR_MISS_PER_SET) {
            const line = recorded(NEAR_MISS_TIP)
              ? t(`${NEAR_MISS.en} ${NEAR_MISS_TIP.en}`, `${NEAR_MISS.hi} ${NEAR_MISS_TIP.hi}`)
              : NEAR_MISS;
            if (this.offer("count", line, now, true)) this.nearMisses++;
          }
          break;
        }
        // First-rep range (28 Dec 2026): the first movement of each side sets the person's range and is not counted.
        // A line that is not recorded yet is not chosen (it would be silent): the screen shows its words.
        case "range-start":
          if (recorded(RANGE_FIRST)) this.offer("milestone", RANGE_FIRST, now);
          break;
        case "range-set": {
          // A normal-sized rep that replaced a minimum range was counted like any rep: nothing more is said.
          if (e.revised) break;
          this.newSet();
          const line = e.remaining > 0 ? RANGE_OTHER_SIDE : RANGE_NOW_COUNT;
          if (recorded(line)) this.offer("milestone", line, now);
          break;
        }
        case "range-retry": {
          // The one response of an exercise run. Nothing has moved yet: the opening line again ("once more" would be
          // odd). Otherwise one line for both reasons (too small, or a form fault): never asking for more than is comfortable.
          const line = e.reason === "waiting" ? RANGE_FIRST : RANGE_AGAIN;
          if (recorded(line)) this.offer("milestone", line, now);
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
          this.offer("count", line, now, true);
          break;
        }
        case "hold-complete":
          this.offer("milestone", t("Hold complete. Well done.", "होल्ड पूरा। बहुत बढ़िया।"), now);
          break;
        case "placement":
          if (e.ok) {
            this.framingRestored("placement");
            this.offer("milestone", t("That's perfect. Begin whenever you're ready.", "बहुत बढ़िया। जब आप तैयार हों, शुरू कीजिए।"), now);
          } else this.framing(e.issue ? framingText(e.issue) : t("Let's get you back into place, take your time.", "चलिए, आराम से अपनी पोज़िशन में आ जाइए।"), now, "placement");
          break;
        case "place-reason": {
          // In the right place (28 Dec 2026): the one reason that is not about the picture's edges. No metres.
          const line = placeText(e.reason, null);
          if (recorded(line)) this.framing(line, now, "placement");
          break;
        }
        case "framing":
          // The reason changed while waiting to be placed (fix 2.2): say the new one.
          this.framing(framingText(e.issue), now, "placement");
          break;
        case "baseline-retry":
          this.offer("setup", t("Stay just as you are for a moment, please.", "एक पल ऐसे ही रुकिए, हिलिए मत।"), now);
          break;
        case "visibility":
          if (!e.ok) {
            const en = bodyPartNames(e.missing, "en");
            const hi = bodyPartNames(e.missing, "hi");
            this.framing(
              en
                ? t(`I can't quite see your ${en}. Could you step back a little?`, hi === "सिर" ? "मुझे आपका सिर ठीक से नहीं दिख रहा। क्या आप थोड़ा पीछे आ सकते हैं?" : `मुझे आपके ${hi} ठीक से नहीं दिख रहे। क्या आप थोड़ा पीछे आ सकते हैं?`)
                : t("I can't see all of you yet. Could you move back a little?", "आप अभी पूरे नहीं दिख रहे। क्या थोड़ा पीछे आ सकते हैं?"),
              now,
              "visibility",
            );
          } else this.framingRestored("visibility");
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
