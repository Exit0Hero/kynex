/**
 * Phase 7 (P7.8): what the Movement Lab may claim about the camera view and measurement readiness. The view tracker's
 * per-frame confidence is smoothed over time (time constant ~0.6 s) with hysteresis: a view is NAMED only once the
 * smoothed confidence reaches 0.5 (and stays named until it drops below 0.4); otherwise it is shown as "uncertain" and
 * view-dependent measurements are withheld. "Ready" needs the engine's own measurement availability AND a named view.
 * Confidence is the view tracker's geometric margin, not a probability and not clinical accuracy.
 */
import type { FrameReliability, ViewEstimate } from "@kynex/motion-experimental";

export interface Readiness {
  /** Text for the view chip, e.g. "front view" or "view uncertain". */
  label: string;
  named: boolean;
  /** Smoothed view confidence 0-1. */
  confidence: number;
  ready: boolean;
  /** Why the measurement is not ready (empty when ready). */
  reasons: string[];
  /** Camera orientation note (tilt, mirroring), or null. */
  orientation: string | null;
  /** The view to hand to view-dependent measurements: the tracker's view when named, otherwise "uncertain". */
  gatedView: ViewEstimate | null;
}

export class ViewGate {
  private c = 0;
  private t: number | null = null;
  private named = false;
  private readonly tauMs: number; private readonly enter: number; private readonly exit: number;
  constructor(tauMs = 600, enter = 0.5, exit = 0.4) { this.tauMs = tauMs; this.enter = enter; this.exit = exit; }
  reset() { this.c = 0; this.t = null; this.named = false; }
  update(v: ViewEstimate | null, rel: FrameReliability | null, t: number): Readiness {
    const definite = !!v && v.view !== "uncertain" && v.view !== "changing";
    const x = definite ? v!.confidence : 0;
    const dt = this.t === null ? this.tauMs : Math.max(0, t - this.t);
    this.t = t;
    const a = 1 - Math.exp(-dt / this.tauMs);
    this.c += a * (x - this.c);
    this.named = definite && (this.named ? this.c >= this.exit : this.c >= this.enter);
    const reasons: string[] = [];
    if (!v) reasons.push("no pose");
    else if (!this.named) reasons.push(v.view === "changing" ? "camera view changing" : `camera view uncertain (confidence ${Math.round(this.c * 100)}%)`);
    for (const r of rel?.reasons ?? []) if (!reasons.includes(r)) reasons.push(r);
    const tilt = v?.rollDeg !== null && v?.rollDeg !== undefined && Math.abs(v.rollDeg) >= 15 ? `camera tilted ${Math.round(v.rollDeg)}°` : null;
    const orientation = [tilt, v?.mirroredSuspected ? "video probably mirrored" : null].filter(Boolean).join(" · ") || null;
    return {
      label: !v ? "no pose" : this.named ? `${v.view} view` : v.view === "changing" ? "view changing" : "view uncertain",
      named: this.named,
      confidence: this.c,
      ready: !!rel?.measurementAvailable && this.named,
      reasons,
      orientation,
      gatedView: v ? (this.named ? v : { ...v, view: "uncertain" }) : null,
    };
  }
}

/** Combine a gate result (computed before the frame's reliability) with that reliability.
 *  `viewDependent` is false when the measurement needs no particular camera view (free movement, required view
 *  "any"): then the view gate does not withhold it (Phase 5/6 semantics: only the tracker's own "uncertain" view
 *  blocks it, through the reliability), and readiness does not require a named view. The view is still LABELLED
 *  uncertain; it is just not a reason to withhold a view-independent measurement. */
export function withReliability(r: Readiness, rel: FrameReliability | null, viewDependent = true): Readiness {
  const reasons = (viewDependent ? [...r.reasons] : r.reasons.filter((x) => !/^camera view (uncertain|changing)/.test(x)));
  for (const x of rel?.reasons ?? []) if (!reasons.includes(x)) reasons.push(x);
  return { ...r, ready: !!rel?.measurementAvailable && (r.named || !viewDependent), reasons };
}
