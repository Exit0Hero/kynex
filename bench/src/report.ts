import type { Aggregate } from "./score.ts";
import type { RunMeta } from "./meta.ts";

const f = (x: number | null | undefined, d = 1) => (x === null || x === undefined || !Number.isFinite(x) ? "–" : x.toFixed(d));
const pct = (x: number) => (Number.isFinite(x) ? (100 * x).toFixed(1) : "–");
const ci = (c: [number, number], scale = 100, d = 1) => (Number.isFinite(c[0]) ? `${(c[0] * scale).toFixed(d)}–${(c[1] * scale).toFixed(d)}` : "–");

export const AGG_HEADER = "| rows | seq | precision % (95% CI) | recall % (95% CI) | FP | missed | partial ok % | full ok % | side err % | peak abs err med / p95 | peak bias (95% CI) | lag med / p95 ms | still metric SD | still landmark % BH | interruptions |";
export const AGG_RULE = "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|";

export function aggRow(label: string, a: Aggregate): string {
  return `| ${label} | ${a.sequences} | ${pct(a.precision)} (${ci(a.precisionCI)}) | ${pct(a.recall)} (${ci(a.recallCI)}) | ${a.falsePositives} | ${a.missed} | ${pct(a.partialAcc)} | ${pct(a.fullAcc)} | ${a.sideErrorRate === null ? "–" : pct(a.sideErrorRate)} | ${f(a.peakAbsMedian)} / ${f(a.peakAbsP95)} | ${f(a.peakBias)} (${ci(a.peakBiasCI, 1)}) | ${f(a.lagMedianMs, 0)} / ${f(a.lagP95Ms, 0)} | ${f(a.stillMetricSd, 2)} | ${f(a.stillLandmarkPct, 2)} | ${a.interruptions} |`;
}

export function metaBlock(m: RunMeta): string {
  return [
    `- Evidence: **${m.evidence}**${m.evidence === "SYNTHETIC" ? " (generator labels; not real-world accuracy)" : m.evidence === "RECORDED_REFERENCE" ? " (reference-relative to the annotator; not clinical accuracy)" : ""}`,
    `- Commit: \`${m.commit}\` · engine: ${m.engine} · pipeline: ${m.pipeline}`,
    `- Device: ${m.device} · browser/runtime: ${m.browser} · model: ${m.model} · backend: ${m.backend} · resolution: ${m.resolution}`,
    `- Switches: \`${JSON.stringify(m.switches)}\``,
    `- Dataset: ${m.dataset}${m.seed !== undefined ? ` · seed ${m.seed}` : ""} · created ${m.createdAt}`,
  ].join("\n");
}
