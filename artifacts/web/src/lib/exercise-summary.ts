/**
 * Camera remediation, section 19: a simple end-of-exercise summary for ordinary users. Counts only what the camera
 * engine decided (no clinical score, no "form accuracy %"); camera problems are reported as camera problems, never
 * against the patient. Works for both engines: Original-engine reps carry no classification, so it falls back to
 * full / faults.
 */
type Side = "left" | "right";

export interface SummaryRep {
  full: boolean;
  faults: string[];
  side: Side | null;
  classification?: "completed" | "completed-deviation" | "partial" | "uncertain";
  observations?: { support?: "not-seen" | "possible" | "unknown"; source?: "direct" | "proxy" };
}

export interface SummaryInput {
  kind: "reps" | "hold" | "timed-balance";
  target: number;
  reps: SummaryRep[];
  uncertain: number;
  holds: { completed: boolean; seconds: number }[];
  trackingLosses: number;
  lostSeconds: number;
  /** Share of frames with the body seen (0..1) or null. */
  visibleRatio: number | null;
  /** Fault id -> plain-language message. */
  faultText: (id: string) => string;
}

export interface ExerciseSummary {
  target: number;
  completed: number;
  acceptable: number;
  /** Counted rep numbers (1-based, in order) with a form deviation, and what it was. */
  deviations: { rep: number; what: string[] }[];
  partial: number;
  uncertain: number;
  /** Counted rep numbers where possible support use was seen; unknown = hands not seen in those reps. */
  supportPossible: number[];
  supportUnknown: number;
  /** How the movement was measured (calf raise etc.): direct landmarks vs movement proxy. */
  measuredBy: { direct: number; proxy: number };
  holdsCompleted: number;
  bestHoldSeconds: number | null;
  trackingLosses: number;
  lostSeconds: number;
  visiblePercent: number | null;
}

export function summarise(i: SummaryInput): ExerciseSummary {
  const counted = i.reps.filter((r) => r.full);
  const deviations: ExerciseSummary["deviations"] = [];
  const supportPossible: number[] = [];
  let supportUnknown = 0, direct = 0, proxy = 0;
  counted.forEach((r, k) => {
    if (r.faults.length) deviations.push({ rep: k + 1, what: [...new Set(r.faults.map(i.faultText))] });
    if (r.observations?.support === "possible") supportPossible.push(k + 1);
    if (r.observations?.support === "unknown") supportUnknown++;
    if (r.observations?.source === "direct") direct++;
    if (r.observations?.source === "proxy") proxy++;
  });
  return {
    target: i.target,
    completed: counted.length,
    acceptable: counted.filter((r) => !r.faults.length).length,
    deviations,
    partial: i.reps.filter((r) => !r.full).length,
    uncertain: i.uncertain,
    supportPossible,
    supportUnknown,
    measuredBy: { direct, proxy },
    holdsCompleted: i.holds.filter((h) => h.completed).length,
    bestHoldSeconds: i.holds.length ? Math.max(...i.holds.map((h) => h.seconds)) : null,
    trackingLosses: i.trackingLosses,
    lostSeconds: i.lostSeconds,
    visiblePercent: i.visibleRatio === null ? null : Math.round(i.visibleRatio * 100),
  };
}

type L = "en" | "hi";
/** Plain-language lines for the summary card (English / Hindi). */
export function summaryLines(s: ExerciseSummary, kind: SummaryInput["kind"], lang: L): string[] {
  const en = lang === "en";
  const out: string[] = [];
  if (kind === "reps") {
    out.push(en ? `${s.completed} of ${s.target} reps completed` : `${s.target} में से ${s.completed} रेप पूरे`);
    // Windows Chrome test (11 Dec 2026): "with good form" overstated what was measured. A rep without a fault may have had
    // checks the camera could not make (not assessable from this view), so the line says what was observed.
    if (s.completed) out.push(en ? `${s.acceptable} with no form problems seen` : `${s.acceptable} में फ़ॉर्म की कोई समस्या नहीं दिखी`);
    for (const d of s.deviations.slice(0, 4)) out.push(en ? `Rep ${d.rep}: ${d.what.join(", ")}` : `रेप ${d.rep}: ${d.what.join(", ")}`);
    if (s.deviations.length > 4) out.push(en ? `…and ${s.deviations.length - 4} more reps with a form note` : `…और ${s.deviations.length - 4} रेप पर फ़ॉर्म नोट`);
    if (s.partial) out.push(en ? `${s.partial} partial (not the full range)` : `${s.partial} अधूरे (पूरी सीमा नहीं)`);
    if (s.uncertain) out.push(en ? `${s.uncertain} movement${s.uncertain > 1 ? "s" : ""} the camera could not confirm (not counted, not your fault)` : `${s.uncertain} हरकत कैमरा पक्का नहीं कर सका (गिनी नहीं गई, आपकी गलती नहीं)`);
    if (s.supportPossible.length) out.push(en ? `Possible support use (wall, door or chair) in rep ${s.supportPossible.join(", ")}` : `रेप ${s.supportPossible.join(", ")} में शायद सहारा लिया`);
    if (s.measuredBy.proxy) out.push(en ? `${s.measuredBy.proxy} rep${s.measuredBy.proxy > 1 ? "s" : ""} measured from the ankle (feet not clearly seen)` : `${s.measuredBy.proxy} रेप टखने से नापे गए (पैर साफ़ नहीं दिखे)`);
  } else {
    out.push(en ? `${s.holdsCompleted} hold${s.holdsCompleted === 1 ? "" : "s"} completed` : `${s.holdsCompleted} होल्ड पूरे`);
    if (s.bestHoldSeconds !== null) out.push(en ? `Longest: ${Math.round(s.bestHoldSeconds)} s` : `सबसे लंबा: ${Math.round(s.bestHoldSeconds)} सेकंड`);
  }
  if (s.trackingLosses) out.push(en ? `Camera lost you ${s.trackingLosses} time${s.trackingLosses > 1 ? "s" : ""} (${Math.round(s.lostSeconds)} s in total)` : `कैमरा ${s.trackingLosses} बार आपको नहीं देख पाया (${Math.round(s.lostSeconds)} सेकंड)`);
  return out;
}
