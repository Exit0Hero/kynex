// Compare two skeleton-stability.ts JSON outputs (baseline vs candidate) clip by clip, overall and by split.
// usage: node bench/camera/compare-stability.mjs base.json candidate.json [--clips]
import { readFileSync } from "node:fs";
const [basePath, candPath, flag] = process.argv.slice(2);
const base = JSON.parse(readFileSync(basePath, "utf8")), cand = new Map(JSON.parse(readFileSync(candPath, "utf8")).map((r) => [r.id, r]));
const ok = (v) => typeof v === "number" && Number.isFinite(v);
const q = (v, p) => { const s = v.filter(ok).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const f = (v, d = 4) => (ok(v) ? v.toFixed(d) : "–");
const pairs = base.map((b) => [b, cand.get(b.id)]).filter(([, c]) => c);
function summary(label, ps) {
  const ratio = ps.map(([b, c]) => c.jitterDrawn / b.jitterDrawn);
  const red = (k) => ps.map(([b]) => 1 - b.jitterDrawn / b.jitterRaw);
  const redC = ps.map(([, c]) => 1 - c.jitterDrawn / c.jitterRaw);
  const lagB = ps.map(([b]) => b.lagFineMs), lagC = ps.map(([, c]) => c.lagFineMs);
  const cvB = ps.map(([b]) => b.boneCvDrawn - b.boneCvRaw), cvC = ps.map(([, c]) => c.boneCvDrawn - c.boneCvRaw);
  const spB = ps.map(([b]) => b.spikeDrawn), spC = ps.map(([, c]) => c.spikeDrawn);
  const worse = ps.filter(([b, c]) => c.jitterDrawn > b.jitterDrawn * 1.02).length;
  const lagWorse = ps.filter(([b, c]) => ok(b.lagFineMs) && ok(c.lagFineMs) && c.lagFineMs > b.lagFineMs + 5).length;
  console.log(`${label}: clips ${ps.length} | jitter reduction vs raw: base median ${(100 * q(red(), .5)).toFixed(1)}%, cand ${(100 * q(redC, .5)).toFixed(1)}% | cand/base drawn jitter median ${f(q(ratio, .5), 3)} p10 ${f(q(ratio, .1), 3)} p90 ${f(q(ratio, .9), 3)} | clips with >2% more jitter ${worse} | sub-frame delay ms median ${q(lagB, .5)} -> ${q(lagC, .5)}, p90 ${q(lagB, .9)} -> ${q(lagC, .9)}, max ${q(lagB, 1)} -> ${q(lagC, 1)}, clips >5 ms slower ${lagWorse} | limb CV drawn-raw median ${f(q(cvB, .5), 4)} -> ${f(q(cvC, .5), 4)} | spike frames median ${f(100 * q(spB, .5), 2)}% -> ${f(100 * q(spC, .5), 2)}%`);
}
summary("all", pairs);
for (const s of [...new Set(pairs.map(([b]) => b.split))]) summary(`split ${s}`, pairs.filter(([b]) => b.split === s));
const near = pairs.filter(([b]) => b.torso >= q(pairs.map(([x]) => x.torso), .5)), far = pairs.filter(([b]) => b.torso < q(pairs.map(([x]) => x.torso), .5));
summary("larger torso half", near); summary("smaller torso half", far);
if (flag === "--clips") for (const [b, c] of pairs) console.log(`${b.id.padEnd(32)} ${b.split.padEnd(6)} torso ${f(b.torso, 3)} jitter ${f(b.jitterRaw)} ${f(b.jitterDrawn)} -> ${f(c.jitterDrawn)} delay ${b.lagFineMs} -> ${c.lagFineMs} cv ${f(b.boneCvDrawn, 3)} -> ${f(c.boneCvDrawn, 3)}`);
