// Our angle formulas against the laboratory's own joint angles, both from the same markers (no camera).  node formula.ts <ref-comfi> <people,..> [V for every person]
// "shape" = error after taking away each recording's constant offset: what is left when only the zero point differs.
import { ANGLES } from "./angles.ts"; import { lab } from "./comfi.ts";
const [dir, who, verbose] = process.argv.slice(2), avg = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length, q = (x: number[], p: number) => [...x].sort((a, b) => a - b)[Math.min(x.length - 1, Math.floor(p * x.length))]!;
console.log("angle | task | people | mean abs | rms | bias | 95% | shape rms | range error | error at the top tenth | follows lab (r)");
for (const [a, A] of Object.entries(ANGLES)) if (A.lab) for (const task of A.tasks) {
  const all: number[] = [], raised: number[] = [], shape: number[] = [], range: number[] = [], top: number[] = [], rr: number[] = []; let n = 0;
  for (const person of who!.split(",")) { const L = lab(dir!, person, task, 0, person === "4162" ? "4279" : person); if (!L) continue; n++; const mine: number[] = [];
    for (const s of ["left", "right"] as const) { const o: number[] = [], z: number[] = []; L.frames.forEach((f, i) => { const x = A.ours(f, s), y = L.angles[i]![A.lab!(s)]! * 57.2958; if (Number.isFinite(x) && Number.isFinite(y)) { o.push(x); z.push(y); if (a.startsWith("side") && y > 15 && Math.abs(L.angles[i]![A.lab!(s).replace("Abduction_Adduction", "Flexion_Extension")]! * 57.2958) < 25) raised.push(Math.abs(x - y)); } });
      if (o.length < 50) continue; const d = o.map((x, i) => x - z[i]!), m = avg(d), mo = avg(o), mz = avg(z), h = q(z, 0.9); all.push(...d); mine.push(...d); shape.push(...d.map((x) => x - m)); range.push(q(o, 0.98) - q(o, 0.02) - q(z, 0.98) + q(z, 0.02)); top.push(avg(d.filter((_, i) => z[i]! >= h)));
      rr.push(avg(o.map((x, i) => (x - mo) * (z[i]! - mz))) / Math.sqrt(avg(o.map((x) => (x - mo) ** 2)) * avg(z.map((x) => (x - mz) ** 2)))); }
    if (verbose) console.log(`   ${person} ${a} ${task}: mean abs ${avg(mine.map(Math.abs)).toFixed(1)} bias ${avg(mine).toFixed(1)}`); }
  if (n) console.log(`${a} | ${task} | ${n} | ${avg(all.map(Math.abs)).toFixed(1)} | ${Math.sqrt(avg(all.map((x) => x * x))).toFixed(1)} | ${avg(all).toFixed(1)} | ${q(all.map(Math.abs), 0.95).toFixed(0)} | ${Math.sqrt(avg(shape.map((x) => x * x))).toFixed(1)} | ${avg(range).toFixed(0)} | ${avg(top).toFixed(0)} | ${avg(rr).toFixed(2)}${raised.length ? ` | leg raised sideways: mean abs ${avg(raised).toFixed(1)} (${raised.length} pictures)` : ""}`); }
