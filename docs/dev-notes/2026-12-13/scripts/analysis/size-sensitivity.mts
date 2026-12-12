// Body-size check sensitivity on the 24 phone recordings (one person: false REJECTION only; false acceptance of a
// different person cannot be measured with one participant). Mirrors subject-continuity.ts dims()/plausible():
// visibility >= 0.2, shoulder width (11-12), torso per visible side; profile = last 90 measurable frames (>= 15);
// candidate = 1 s window (~13 frames) median.
import { readFileSync, readdirSync } from "node:fs";
const X = "D:/dev/kynex-wt/reacq/lib/motion-experimental/src"; const { unpackDiagFrame } = await import(`file:///${X}/replay.ts`);
const med = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]!;
const d3 = (a: any, b: any) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const SETS: [string, string[]][] = [
  ["phone-2026-12-12-retest", ["squat", "calf-raise", "forward-lunge", "glute-bridge", "elbow-flexion", "neck-side-bend", "chin-tuck", "neck-rotation", "shoulder-flexion"]],
  ["phone-2026-12-12-physical", ["squat", "forward-lunge", "calf-raise", "single-leg-balance", "glute-bridge", "neck-rotation", "neck-side-bend", "chin-tuck", "shoulder-flexion", "shoulder-abduction", "elbow-flexion", "shoulder-shrug", "forward-bend", "side-bend", "trunk-rotation"]],
];
const RANGES: [number, number][] = [[0.8, 1.25], [0.75, 1.33], [0.7, 1.43]];
const tot = RANGES.map(() => ({ out: 0, n: 0 }));
console.log("exercise | windows | partial dims % | outside 0.80-1.25 / 0.75-1.33 / 0.70-1.43 | min-max ratio");
for (const [dir, ids] of SETS) {
  const D = `D:/dev/kynex-fixtures/${dir}/`;
  const files = readdirSync(D).filter((f) => f.startsWith("session-")).sort((a, b) => +a.match(/run(\d+)/)![1] - +b.match(/run(\d+)/)![1]);
  files.forEach((f, k) => {
    const P = JSON.parse(readFileSync(D + f, "utf8")).run.frames.filter((x: any) => x.pf).map((x: any) => unpackDiagFrame(x.pf));
    const ok = (w: any, i: number) => w[i] && (w[i].visibility ?? 1) >= 0.2;
    const dims = P.map((p: any) => { const w = p.world; const sh = ok(w, 11) && ok(w, 12) ? d3(w[11], w[12]) : null;
      const s = ([[11, 23], [12, 24]] as const).filter(([a, b]) => ok(w, a) && ok(w, b)).map(([a, b]) => d3(w[a], w[b]));
      const to = s.length ? s.reduce((x, y) => x + y, 0) / s.length : null; return sh === null && to === null ? null : { sh, to, partial: sh === null || s.length < 2 }; }).filter(Boolean) as any[];
    const partial = dims.filter((d) => d.partial).length / Math.max(1, dims.length);
    const outs = RANGES.map(() => 0); let n = 0, lo = Infinity, hi = -Infinity;
    for (let i = 90; i + 13 <= dims.length; i += 13) {
      const prof = dims.slice(i - 90, i), win = dims.slice(i, i + 13);
      const r = (k: "sh" | "to") => { const p = prof.map((d) => d[k]).filter((x) => x !== null), c = win.map((d) => d[k]).filter((x) => x !== null);
        return p.length >= 15 && c.length ? med(c) / med(p) : null; };
      const rs = [r("sh"), r("to")].filter((x) => x !== null) as number[]; if (!rs.length) continue; n++;
      for (const x of rs) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
      RANGES.forEach(([a, b], j) => { if (rs.some((x) => x < a || x > b)) outs[j]++; });
    }
    RANGES.forEach((_, j) => { tot[j].out += outs[j]; tot[j].n += n; });
    console.log(`${dir.slice(-8)} ${ids[k]} | ${n} | ${(100 * partial).toFixed(0)} | ${outs.map((o) => n ? (100 * o / n).toFixed(1) : "-").join(" / ")} | ${lo.toFixed(2)}-${hi.toFixed(2)}`);
  });
}
console.log("ALL windows outside:", tot.map((t, j) => `${RANGES[j].join("-")}: ${(100 * t.out / t.n).toFixed(2)}% of ${t.n}`).join(" | "));
