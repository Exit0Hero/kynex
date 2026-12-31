// DEVELOPMENT ONLY: does the body model's shoulder turn follow the head? node bench/cervical/coupling.ts <out dir>
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { headFromFaceMatrix, toAngles, torsoOf } from "../../lib/motion-experimental/src/cervical/index.ts";
const dir = process.argv[2]!, pt = (v: number[]) => ({ x: v[0]!, y: v[1]!, z: v[2]!, visibility: v[3]! });
const range = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return `${s[Math.floor(s.length * 0.05)]!.toFixed(0)}..${s[Math.floor(s.length * 0.95)]!.toFixed(0)}`; };
for (const f of readdirSync(dir).filter((x) => x.startsWith("clips-"))) {
  const h: number[] = [], t: number[] = [], w: number[] = [];
  for (const x of JSON.parse(readFileSync(join(dir, f), "utf8"))) {
    const q = x.m && headFromFaceMatrix(x.m), b = x.i && torsoOf({ t: x.t, aspect: x.a, image: x.i.map(pt), world: x.w.map(pt) });
    if (q && b) { h.push(toAngles(q).yaw); t.push(b.yaw); w.push(Math.abs(x.i[11][0] - x.i[12][0])); }
  }
  if (h.length < 30) continue;
  const m = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length, mh = m(h), mt = m(t);
  const c = m(h.map((v, i) => (v - mh) * (t[i]! - mt))), vh = m(h.map((v) => (v - mh) ** 2)), vt = m(t.map((v) => (v - mt) ** 2));
  console.log(f.slice(6, -5).padEnd(6), `head turn ${range(h)}`.padEnd(22), `shoulder turn ${range(t)}`.padEnd(26), `correlation ${(c / Math.sqrt(vh * vt)).toFixed(2)}, shoulder degrees per head degree ${(c / vh).toFixed(2)}, shoulder width in picture ${(Math.min(...w) / Math.max(...w)).toFixed(2)}`);
}
