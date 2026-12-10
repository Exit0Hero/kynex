/**
 * DEVELOPMENT-ONLY P6.12 investigation: are the Phase 5 peak rates above 500 deg/s genuine fast movement, sampling
 * artefacts or landmark jitter? Inputs: (1) the Phase 5 Movement Lab export of pose_1.mp4 played to the fake camera
 * (live, ~13 fps, inference-time clock); (2) MediaPipe Full on the SAME clip's frames offline at the source 30 fps
 * (bench/out/models/mp-full-pose1-CPU.json, world landmarks). Same knee-flexion definition as anatomy.ts (3D estimate).
 * Raw and filtered rates are reported side by side; nothing is clamped.  node bench/regional/temporal.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { extended as X } from "../../lib/motion-experimental/src/index.ts";

const here = dirname(fileURLToPath(import.meta.url));
const res = join(here, "..", "results", "2026-12-10-extended");
type P = number[];
const angle = (a: P, b: P, c: P) => { const u = [a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!], v = [c[0]! - b[0]!, c[1]! - b[1]!, c[2]! - b[2]!]; const d = Math.hypot(...u) * Math.hypot(...v); return d > 0 ? (Math.acos(Math.max(-1, Math.min(1, (u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) / d))) * 180) / Math.PI : null; };
const knee = (w: P[] | null, s: "left" | "right", joint: "knee" | "elbow" = "knee") => { if (!w) return null; const [h, k, a] = joint === "elbow" ? (s === "left" ? [11, 13, 15] : [12, 14, 16]) : s === "left" ? [23, 25, 27] : [24, 26, 28]; if ([h, k, a].some((i) => (w[i]![3] ?? 1) < 0.5)) return null; const g = angle(w[h]!, w[k]!, w[a]!); return g === null ? null : 180 - g; };

const off = JSON.parse(readFileSync(join(here, "..", "out", "models", "mp-full-pose1-CPU.json"), "utf8")) as { frames: { world?: P[] }[] };
const live = JSON.parse(readFileSync(join(res, "inputs", "phase5-lab-export-pose1.json"), "utf8")) as { frames: { t: number; p: Record<string, number | null> }[] };
const rows: string[] = [];
const L = (s = "") => rows.push(s);
const f = (v: number | null | undefined, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : v.toFixed(d));
const describe = (name: string, s: X.Sample[]) => {
  const r = X.rates(s);
  const spikesAtPeak = r.rawPeak?.cause;
  const sustainedRaw = r.rawRates.filter((x) => Math.abs(x.rate) > 500).length;
  return `| ${name} | ${r.n} | ${f(r.medianDtMs)} | ${f(r.rawPeak?.rate)} | ${spikesAtPeak ?? "–"} | ${sustainedRaw} | ${r.spikes.length} | ${f(r.filteredPeak?.rate)} (window ${f(r.windowMs)} ms) | ${f(X.peakAcceleration(r))} |`;
};
L("# P6.12: are the Phase 5 peak rates above 500 deg/s real? (10 Dec 2026)");
L();
L("Signals: knee and elbow flexion (3D estimates, anatomy.ts definitions) on pose_1.mp4 (a dance clip with fast leg movement). Raw = finite difference between consecutive samples; filtered = local linear regression over max(120 ms, 2.5 sampling intervals) after Hampel spike removal (3 MAD, 200 ms). No clamping anywhere.");
L();
L("| Series | Samples | Median dt ms | Raw peak deg/s | Raw peak cause | Raw steps > 500 deg/s | Hampel spikes | Filtered peak deg/s | Peak acceleration proxy deg/s² (filtered) |");
L("|---|---|---|---|---|---|---|---|---|");
for (const joint of ["knee", "elbow"] as const) for (const side of ["left", "right"] as const) {
  const s30: X.Sample[] = off.frames.map((fr, i) => ({ t: (i * 1000) / 30, v: knee(fr.world ?? null, side, joint) }));
  L(describe(`${side} ${joint}: offline 30 fps (source rate)`, s30));
  // Same offline stream resampled to the live app's cadence (every 2nd and every 3rd frame).
  L(describe(`${side} ${joint}: offline every 2nd frame (15 fps)`, s30.filter((_, i) => i % 2 === 0)));
  L(describe(`${side} ${joint}: offline every 3rd frame (10 fps)`, s30.filter((_, i) => i % 3 === 0)));
  const sl: X.Sample[] = live.frames.map((fr) => ({ t: fr.t, v: fr.p[`${side} ${joint} flexion`] ?? null }));
  L(describe(`${side} ${joint}: Phase 5 live export (~13 fps)`, sl));
}
L();
// Uneven timing in the live export: inference-time clock.
const dts = live.frames.slice(1).map((fr, i) => fr.t - live.frames[i]!.t).sort((a, b) => a - b);
L(`Live export frame intervals: min ${dts[0]} ms, median ${dts[dts.length >> 1]} ms, p95 ${dts[Math.floor(dts.length * 0.95)]} ms, max ${dts.at(-1)} ms.`);
L();
L("## Conclusion (evidence tier: RECORDED VIDEO, no ground truth)");
L();
L("- **Mostly genuine fast movement.** pose_1.mp4 is a dance clip. At the source 30 fps the right knee exceeds 500 deg/s on 13 consecutive steps with no spike at the peak (filtered peak ~1,230 deg/s): a fast kick, not jitter.");
L("- **Some jitter at 30 fps.** The left-elbow raw peak (538 deg/s) sits on a Hampel-flagged single-frame spike; after spike removal the filtered peak is ~406 deg/s. Both are reported; nothing is clamped.");
L("- **Low sampling under-reads, it does not inflate.** Resampling the same stream to 15 / 10 fps lowers the measured peaks (right knee 1,285 -> 652 / 827 raw, 1,231 -> 595 / 410 filtered). The live app's ~13 fps therefore UNDER-estimates fast peaks.");
L("- **No timestamp artefacts in the Phase 5 export.** Intervals are 58-103 ms (none under half the median), so no peak there is classified as a short-interval artefact. Its 518 deg/s right-elbow step is sustained (no spike) and its filtered peak is ~406 deg/s, consistent with fast arm movement in this clip plus some noise.");
L("- **What changed in the Lab:** analytics now show raw and filtered peak rates side by side, the spike count and the cause of the raw peak, instead of one raw number.");
writeFileSync(join(res, "temporal.md"), rows.join("\n"));
console.log(rows.join("\n"));
