import type { MobilityResult, MobilityTest } from "@kynex/api-client-react";
import { mobility } from "@kynex/motion-experimental";

/**
 * The mobility report (approved drawing 31 Dec 2026, docs/mobility/). Only finished tests count, and only those
 * measured the same way. Tests on one day are read together, so "Try again" fills a gap in today's report.
 * The baseline of each joint and side is its first measured day.
 */
export type Joint = MobilityResult["joint"];
export type Side = MobilityResult["side"];
export interface ReportRow {
  joint: Joint;
  side: Side;
  /** Whole degrees; null = the camera did not see it clearly. */
  value: number | null;
  change: { kind: "none" } | { kind: "first" } | { kind: "same" } | { kind: "changed"; deg: number };
}
export interface MobilityReport {
  day: string;
  /** The first test's day, when this report is a later one. */
  baselineDay: string | null;
  rows: ReportRow[];
}

const ORDER: [Joint, Side][] = [["neck", "left"], ["neck", "right"], ["shoulder", "left"], ["shoulder", "right"], ["hip", null], ["ankle", "left"], ["ankle", "right"]];

export function mobilityReport(tests: readonly MobilityTest[], dayOf: (d: Date) => string): MobilityReport | null {
  const newest = tests.filter((t) => t.status === "done").sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  if (!newest) return null;
  const same = tests.filter((t) => t.status === "done" && t.protocol === newest.protocol).map((t) => ({ day: dayOf(new Date(t.createdAt)), results: t.results }));
  const day = dayOf(new Date(newest.createdAt));
  const days = [...new Set(same.map((t) => t.day))].sort();
  const on = (d: string, joint: Joint, side: Side) => same.filter((t) => t.day === d).flatMap((t) => t.results).filter((r) => r.joint === joint && r.side === side);
  const best = (d: string, joint: Joint, side: Side): number | null => {
    const v = on(d, joint, side).flatMap((r) => (r.best === null ? [] : [r.best]));
    return v.length ? Math.max(...v) : null;
  };
  const rows: ReportRow[] = [];
  for (const [joint, side] of ORDER) {
    if (!on(day, joint, side).length) continue;
    const value = best(day, joint, side);
    const first = days.find((d) => best(d, joint, side) !== null);
    let change: ReportRow["change"] = { kind: "none" };
    if (value !== null && days[0] !== day) {
      if (first === undefined || first === day) change = { kind: "first" };
      else {
        const deg = value - best(first, joint, side)!;
        change = Math.abs(deg) < mobility.CHANGE_DEG[joint] ? { kind: "same" } : { kind: "changed", deg };
      }
    }
    rows.push({ joint, side, value, change });
  }
  return { day, baselineDay: days[0] === day ? null : days[0]!, rows };
}

export const JOINT_NAME: Record<Joint, { en: string; hi: string }> = {
  neck: { en: "Neck", hi: "गर्दन" },
  shoulder: { en: "Shoulders", hi: "कंधे" },
  hip: { en: "Hips", hi: "कूल्हे" },
  ankle: { en: "Ankles", hi: "टखने" },
};
export const JOINT_NOTE: Record<Joint, { en: string; hi: string }> = {
  neck: { en: "Ear toward the shoulder", hi: "कान कंधे की ओर" },
  shoulder: { en: "Arm forward and up", hi: "हाथ आगे से ऊपर" },
  hip: { en: "Bending forward from standing", hi: "खड़े होकर आगे झुकना" },
  ankle: { en: "Knee forward over the toes, heel down", hi: "घुटना पंजों के ऊपर, एड़ी ज़मीन पर" },
};
export function changeText(c: ReportRow["change"], en: boolean): string {
  if (c.kind === "first") return en ? "First result" : "पहला नतीजा";
  if (c.kind === "same") return en ? "About the same" : "लगभग वही";
  if (c.kind === "changed") return `${c.deg > 0 ? "+" : "−"}${Math.abs(c.deg)}°`;
  return "";
}
export const sideText = (s: Side, en: boolean) => (s === null ? "" : s === "left" ? (en ? "Left" : "बायाँ") : en ? "Right" : "दायाँ");

/** The same report as plain lines for the PDF (English, as in the session report). */
export function mobilityPdfLines(r: MobilityReport): { text: string; style: "title" | "heading" | "body" | "note" }[] {
  const out: ReturnType<typeof mobilityPdfLines> = [{ text: r.baselineDay ? "Your mobility now" : "Your mobility baseline", style: "title" }, { text: `Test date: ${r.day}${r.baselineDay ? ` | Compared with ${r.baselineDay}` : ""}`, style: "body" }];
  let joint: Joint | null = null;
  for (const row of r.rows) {
    if (row.joint !== joint) out.push({ text: JOINT_NAME[(joint = row.joint)].en, style: "heading" }, { text: JOINT_NOTE[joint].en, style: "note" });
    const change = changeText(row.change, true);
    out.push({ text: `${row.side ? `${sideText(row.side, true)}: ` : ""}${row.value === null ? "Not clearly seen" : `${row.value} deg`}${change ? ` | ${change}` : ""}`, style: "body" });
  }
  out.push({ text: "Camera estimate, not a clinical measurement.", style: "note" });
  return out;
}
