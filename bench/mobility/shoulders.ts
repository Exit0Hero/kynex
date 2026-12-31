// DEVELOPMENT ONLY: how far real shoulders tilt and travel during side bends. node bench/mobility/shoulders.ts <clips-*.json ...> (bench/cervical/face-run.mjs)
import { readFileSync } from "node:fs";
import { neckLever } from "../../lib/motion-experimental/src/mobility/index.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
const pt = (v: number[]) => ({ x: v[0]!, y: v[1]!, z: v[2]!, visibility: v[3]! });
for (const file of process.argv.slice(2)) {
  const sm = new PoseSmoother(), rows: { t: number; line: number; x: number; y: number; w: number; a: number; len: number }[] = [];
  for (const x of JSON.parse(readFileSync(file, "utf8"))) {
    if (!x.i) continue;
    const n = neckLever(sm.apply({ t: x.t, aspect: x.a, image: x.i.map(pt), world: x.w.map(pt) }));
    if (n) rows.push({ t: x.t, line: n.line, x: n.middle.x, y: n.middle.y, w: Math.hypot(n.left.x - n.right.x, n.left.y - n.right.y), a: n.angle, len: Math.hypot(n.head.x - n.base.x, n.head.y - n.base.y) / Math.hypot(n.left.x - n.right.x, n.left.y - n.right.y) });
  }
  const q = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))]! : NaN; };
  const up = rows.filter((r) => Math.abs(r.a) < 6), bent = rows.filter((r) => Math.abs(r.a) > 12);
  const L = q(up.map((r) => r.line), 0.5), X = q(up.map((r) => r.x), 0.5), Y = q(up.map((r) => r.y), 0.5), W = q(up.map((r) => r.w), 0.5), N = q(up.map((r) => r.len), 0.5);
  const A = q(up.map((r) => r.a), 0.5);
  /** How far the shoulders came up to the head beyond what a bend of that size explains, in neck lengths. */
  const rise = (r: (typeof rows)[number]) => { const d = ((r.a - A) * Math.PI) / 180, x = Math.min(1, (Math.abs(Math.sin(d)) * r.len) / N); return Math.sqrt(1 - x * x) - (Math.cos(d) * r.len) / N; };
  const show = (rs: typeof rows) => `tilt ${q(rs.map((r) => Math.abs(r.line - L)), 0.5).toFixed(1)}/${q(rs.map((r) => Math.abs(r.line - L)), 0.95).toFixed(1)}  up ${q(rs.map((r) => (Y - r.y) / W), 0.05).toFixed(2)}..${q(rs.map((r) => (Y - r.y) / W), 0.95).toFixed(2)}  sideways ${q(rs.map((r) => Math.abs(r.x - X) / W), 0.95).toFixed(2)}  neck length ${q(rs.map((r) => r.len / N), 0.05).toFixed(2)}..${q(rs.map((r) => r.len / N), 0.95).toFixed(2)} of ${N.toFixed(2)}  rise ${[0.05, 0.5, 0.95].map((k) => q(rs.map(rise), k).toFixed(2)).join(" ")}`;
  console.log(file.split("clips-")[1]!.replace(".json", "").padEnd(6), `upright n ${String(up.length).padEnd(4)}`, show(up).padEnd(52), `bent n ${String(bent.length).padEnd(4)}`, bent.length ? show(bent) : "");
}
// What the test itself says on the same recordings.
const { MobilityMeasurer } = await import("../../lib/motion-experimental/src/mobility/index.ts");
for (const file of process.argv.slice(2)) {
  const m = new MobilityMeasurer({ joint: "neck", side: null }), sm = new PoseSmoother();
  let warned = 0, measured = 0;
  for (const x of JSON.parse(readFileSync(file, "utf8"))) {
    const l = m.update(x.i ? sm.apply({ t: x.t, aspect: x.a, image: x.i.map(pt), world: x.w.map(pt) }) : null, x.t);
    if (l.shouldersMoving) warned++;
    if (l.angle !== null) measured++;
  }
  const s = m.snapshot();
  console.log(file.split("clips-")[1]!.replace(".json", "").padEnd(6), `measured ${measured}, warned ${warned}, tries ${s.tries.map((t) => `${t.side![0]}${t.angle}`).join(" ")}, lost ${s.lost.join(" ")}`);
}
