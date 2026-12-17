/**
 * FIX-08 (camera remediation): tracking-loss guidance as episodes, not a timer.
 *
 * Root cause of "I can't see you" repeating: the exercise screen offered the line on EVERY frame without a person after
 * 1.5 s, and the coach only held it back for 10 s (setupGapMs), so a person who stepped away heard it every ~10 s
 * forever, alternating with "I can't see your feet" from a second path (tracker visibility events). Measured on the
 * baseline with a camera that never saw a whole body: 5 "I can't see you" + 3 "I can't see your feet" in 60 s.
 *
 * Here one controller owns the episode: normal -> brief interruption (silent) -> persistent (one spoken instruction for
 * the most specific cause the evidence supports) -> response period (silent) -> at most one more line (a reminder, or
 * the new cause if it changed) after a long cooldown, then silence. The spoken budget is per episode, whatever the cause:
 * in the browser demo a close-up flickered between "absent", "out of frame" and "low confidence" and the first version
 * of this controller spoke on every change (7 lines in 72 s). The on-screen hint still follows the current cause. An
 * episode ends only after tracking has been good for `recoverMs` (spurious one-second detections do not reset it); a
 * new episode after that may speak again, but never within `minGapMs` of the last line.
 */

export type LossCause =
  | "absent" // no person detected at all
  | "out-of-frame" // a person, but required body points are outside the picture
  | "low-light" // the picture is dark (measured)
  | "camera" // the camera delivered no frames
  | "low-confidence"; // a person in the picture, points detected with low confidence (unclear why: say so neutrally)

export type GuideState = "normal" | "brief" | "persistent" | "recovering";

export interface GuideInput {
  /** Tracking requirements met on this frame. */
  ok: boolean;
  cause: LossCause | null;
  /** For out-of-frame: which edges (so the line can say which way to move). */
  edges?: ("top" | "bottom" | "left" | "right")[];
}

export interface GuideOptions {
  /** Silent tolerance for short interruptions. */
  briefMs: number;
  /** After a line, the next one (reminder or new cause) no sooner than this. */
  repeatAfterMs: number;
  /** Spoken lines per episode (first line included). */
  maxLines: number;
  /** Any two guidance lines, across episodes, at least this far apart. */
  minGapMs: number;
  /** Tracking must be good this long before the episode ends. */
  recoverMs: number;
}

const DEFAULTS: GuideOptions = { briefMs: 2500, repeatAfterMs: 25000, maxLines: 2, minGapMs: 15000, recoverMs: 5000 };

type L = { en: string; hi: string };

export function lossLine(cause: LossCause, edges: GuideInput["edges"] = []): L {
  switch (cause) {
    case "absent":
      return { en: "I can't see you. Step in front of the phone.", hi: "आप नहीं दिख रहे। फ़ोन के सामने आइए।" };
    case "camera":
      return { en: "The camera has stopped. Check the phone.", hi: "कैमरा रुक गया है। फ़ोन देखिए।" };
    case "low-light":
      return { en: "It's too dark for the camera. Turn on a light.", hi: "कैमरे के लिए बहुत अंधेरा है। लाइट जलाइए।" };
    case "low-confidence":
      return { en: "I can't see you clearly. Check the light and the lens.", hi: "आप साफ़ नहीं दिख रहे। रोशनी और लेंस देखिए।" };
    case "out-of-frame": {
      const e = new Set(edges);
      if (e.has("bottom") && e.has("top")) return { en: "Step back from the phone so I can see all of you.", hi: "फ़ोन से थोड़ा पीछे जाइए ताकि आप पूरे दिखें।" };
      if (e.has("bottom")) return { en: "Your feet are out of view. Step back, or put the phone lower.", hi: "आपके पैर नहीं दिख रहे। पीछे जाइए, या फ़ोन नीचे रखिए।" };
      if (e.has("top")) return { en: "Your head is out of view. Step back a little.", hi: "आपका सिर नहीं दिख रहा। थोड़ा पीछे जाइए।" };
      if (e.has("left") || e.has("right")) return { en: "Move to the middle of the picture.", hi: "तस्वीर के बीच में आइए।" };
      return { en: "Step back so I can see all of you.", hi: "पीछे जाइए ताकि आप पूरे दिखें।" };
    }
  }
}

export class TrackingGuide {
  private o: GuideOptions;
  private state: GuideState = "normal";
  private lostSince: number | null = null;
  private goodSince: number | null = null;
  private said: { key: string; at: number; times: number } | null = null;
  private lastSpokeAt = -Infinity;
  /** Episodes so far (diagnostics). */
  episodes = 0;
  constructor(options: Partial<GuideOptions> = {}) {
    this.o = { ...DEFAULTS, ...options };
  }

  /** A pause or background interval is not evidence of continued loss. Keep speech cooldown. */
  suspend(): void {
    this.state = "normal";
    this.lostSince = this.goodSince = this.said = null;
  }

  get current(): GuideState {
    return this.state;
  }

  /**
   * Call every frame (or every UI tick). Returns the line to speak now, or null. Never returns two lines within
   * causeChangeGapMs, never repeats a cause more than `maxRepeats` times per episode.
   */
  update(i: GuideInput, now: number): { say: L | null; state: GuideState; cause: LossCause | null } {
    if (i.ok) {
      this.lostSince = null;
      if (this.state === "normal") return { say: null, state: "normal", cause: null };
      this.goodSince ??= now;
      if (now - this.goodSince >= this.o.recoverMs) {
        // Reliably restored: the episode ends; a later loss is a new episode.
        this.state = "normal";
        this.said = null;
        this.goodSince = null;
        return { say: null, state: "normal", cause: null };
      }
      this.state = this.state === "brief" ? "brief" : "recovering";
      return { say: null, state: this.state, cause: null };
    }
    this.goodSince = null;
    if (this.state === "normal") {
      this.state = "brief";
      this.lostSince = now;
      this.episodes++;
    }
    this.lostSince ??= now;
    if (this.state === "recovering") this.state = "persistent";
    if (this.state === "brief" && now - this.lostSince < this.o.briefMs) return { say: null, state: "brief", cause: i.cause };
    this.state = "persistent";
    const cause = i.cause ?? "low-confidence";
    const line = lossLine(cause, i.edges);
    let say: L | null = null;
    if (now - this.lastSpokeAt >= this.o.minGapMs) {
      if (!this.said) say = line;
      else if (this.said.times < this.o.maxLines && now - this.said.at >= this.o.repeatAfterMs) say = line;
    }
    if (say) {
      this.said = { key: line.en, at: now, times: (this.said?.times ?? 0) + 1 };
      this.lastSpokeAt = now;
    }
    return { say, state: "persistent", cause };
  }
}

/** The best-supported cause for a frame without usable tracking. */
export function lossCause(x: { framesArriving: boolean; person: boolean; dark: boolean; outOfFrame: boolean; lowConfidence: boolean }): LossCause {
  if (!x.framesArriving) return "camera";
  if (!x.person) return x.dark ? "low-light" : "absent";
  if (x.outOfFrame) return "out-of-frame";
  if (x.dark) return "low-light";
  return "low-confidence";
}

/** Visual advice follows current evidence even while speech is cooling down. */
export function currentLossLine(state: GuideState, cause: LossCause | null, edges: GuideInput["edges"], previous: L | null): L | null {
  if (state !== "persistent" || !cause) return null;
  const next = lossLine(cause, edges);
  return previous && previous.en === next.en && previous.hi === next.hi ? previous : next;
}
