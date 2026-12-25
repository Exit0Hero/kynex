// Synthetic ground-truth check for the drawing smoother at different subject distances (SIMULATED tier).
// A standing body (torso T in image-height units, 16:9 or 3:4 frame) with a wrist moving sideways at 0 / 0.25 / 1.1 Hz,
// amplitude 1.2 T, plus landmark noise of 1.5 % of T (Gaussian, fixed seed). Every frame goes through DisplaySmoother
// and limitDisplayTrail exactly as drawn. Reports RMS error to the true wrist and the largest trailing, in torso
// lengths and in pixels of a 960-px-high preview. Usage: node bench/camera/display-scale-synthetic.mjs
import { DisplaySmoother as Shipped } from "../../lib/motion-experimental/src/filters.ts";
import { limitDisplayTrail } from "../../artifacts/web/src/lib/display-trailing.ts";
const variants = { shipped: () => new Shipped() };
for (const kmax of ["2.5", "1"]) {
  process.env.KX_KMAX = kmax;
  const { DisplaySmoother } = await import(`./display-scale-candidate.ts?kmax=${kmax}`);
  variants[`scale kmax ${kmax}`] = () => new DisplaySmoother();
}
{ const { DisplaySmoother } = await import("./display-noise-candidate.ts"); variants["noise band"] = () => new DisplaySmoother(); }
let seed = 12345;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const rows = [];
for (const aspect of [16 / 9, 3 / 4]) for (const fps of [15, 30]) for (const T of [0.12, 0.25, 0.45]) for (const hz of [0, 0.25, 1.1]) {
  const res = {};
  for (const [name, make] of Object.entries(variants)) {
    seed = 12345; const s = make(); let se = 0, n = 0, trail = 0, still = 0, sn = 0;
    for (let i = 0; i < fps * 60; i++) {
      const t = (i * 1000) / fps, cx = 0.5, cy = 0.5;
      const wx = cx + (1.2 * T * Math.sin(2 * Math.PI * hz * t / 1000)) / aspect, wy = cy;
      const pt = (x, y) => ({ x: x + (0.015 * T * gauss()) / aspect, y: y + 0.015 * T * gauss(), z: 0, visibility: 0.95, presence: 1 });
      const truth = Array.from({ length: 33 }, () => ({ x: cx, y: cy }));
      truth[11] = { x: cx - 0.25 * T / aspect, y: cy - T / 2 }; truth[12] = { x: cx + 0.25 * T / aspect, y: cy - T / 2 };
      truth[23] = { x: cx - 0.15 * T / aspect, y: cy + T / 2 }; truth[24] = { x: cx + 0.15 * T / aspect, y: cy + T / 2 };
      truth[15] = { x: wx, y: wy };
      const f = { t, aspect, world: [], image: truth.map((q) => pt(q.x, q.y)) };
      const d = limitDisplayTrail(s.apply(f), f, f).image[15];
      if (i < fps * 2) continue; // settle
      const e = Math.hypot((d.x - wx) * aspect, d.y - wy) / T;
      se += e * e; n++; trail = Math.max(trail, e);
      if (hz === 0) { still += e; sn++; }
    }
    res[name] = { rms: Math.sqrt(se / n), max: trail };
  }
  rows.push({ aspect: aspect > 1 ? "16:9" : "3:4", fps, T, hz, res });
}
const names = Object.keys(variants);
console.log(`| frame | fps | torso | wrist Hz | ${names.map((n) => `${n} RMS (torso) / px`).join(" | ")} | ${names.map((n) => `${n} max px`).join(" | ")} |`);
console.log(`|${"---|".repeat(4 + 2 * names.length)}`);
for (const r of rows) console.log(`| ${r.aspect} | ${r.fps} | ${r.T} | ${r.hz} | ${names.map((n) => `${r.res[n].rms.toFixed(4)} / ${(r.res[n].rms * r.T * 960).toFixed(2)}`).join(" | ")} | ${names.map((n) => (r.res[n].max * r.T * 960).toFixed(1)).join(" | ")} |`);
