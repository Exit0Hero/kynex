/**
 * Windows Chrome test (11 Dec 2026): a side-on squat counted nothing for 20 s with an amber edge and no words. The engine
 * knew why ("needs a front view"), but its reason flickered with "body points not seen", so the debounced view event never
 * fired and the person was never told to turn. This turns the engine's not-counting reason into one stable hint:
 * shown once the wrong view has been reported over at least SHOW_MS (gaps up to GAP_MS allowed), spoken once per
 * episode, cleared after CLEAR_MS without it. Guidance only: counting rules are unchanged.
 */
export const SHOW_MS = 1500;
export const GAP_MS = 1000;
export const CLEAR_MS = 3000;

const WRONG_VIEW = /^needs a (front|side-on) view$/;

export interface ViewHintUpdate {
  /** The hint to show now, or null. */
  show: "front" | "side" | null;
  /** True on the one frame the hint should be spoken (once per episode). */
  speak: boolean;
}

export class ViewHint {
  private first: number | null = null;
  private last = -Infinity;
  private want: "front" | "side" = "front";
  private shown = false;

  update(notCounting: string | null, now: number): ViewHintUpdate {
    const m = notCounting ? WRONG_VIEW.exec(notCounting) : null;
    if (m) {
      if (this.first === null || now - this.last > GAP_MS) this.first = this.shown ? this.first ?? now : now;
      this.last = now;
      this.want = m[1] === "front" ? "front" : "side";
    } else if (this.shown && now - this.last >= CLEAR_MS) {
      this.shown = false;
      this.first = null;
    } else if (!this.shown && this.first !== null && now - this.last > GAP_MS) {
      this.first = null;
    }
    let speak = false;
    if (!this.shown && this.first !== null && this.last - this.first >= SHOW_MS) {
      this.shown = true;
      speak = true;
    }
    return { show: this.shown ? this.want : null, speak };
  }
}

export const VIEW_HINT_TEXT = {
  front: { en: "Turn to face the phone.", hi: "फ़ोन की ओर मुँह कीजिए।" },
  side: { en: "Turn side-on to the phone.", hi: "फ़ोन की ओर बगल से खड़े होइए।" },
} as const;
