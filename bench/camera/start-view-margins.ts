// The 17 movements lost to the start and camera-angle rules: how far from each limit was the person? 2 Jan 2027, diagnosis only.
// Changes no setting and tries no alternative limit. node bench/camera/start-view-margins.ts <config.json> <id> [<id> ...]
import { readFileSync } from "node:fs";
import { bodyTurn, trunkTurn } from "../../lib/motion-experimental/src/geometry.ts";
import { getExercise } from "../../lib/motion-experimental/src/exercises/index.ts";
import { outAt } from "../../lib/motion-experimental/src/framing.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { cycles, loadSet, rawSignal } from "./movement-audit.ts";

const q = (a: number[], p: number) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.floor(p * (s.length - 1))]! : NaN; };
const [cfg, ...ids] = process.argv.slice(2), sets = (JSON.parse(readFileSync(cfg!, "utf8")) as { sets: { dir: string; map: string; labels: string }[] }).sets;
for (const c of sets.flatMap(loadSet).filter((x) => ids.includes(x.id))) {
  const def = getExercise(c.ex)!, fr = c.input.filter((f) => f.people.length).map((f) => unpackDiagFrame(f.people[0]!) as any), t0 = c.input[0]!.t, s = (t: number) => ((t - t0) / 1000).toFixed(1);
  const low = (f: any, a: number, b: number) => Math.max(f.image[a].y, f.image[b].y), pres = (f: any, i: number) => f.image[i].presence ?? f.image[i].visibility ?? 1;
  const range = (a: number[]) => [0.05, 0.5, 0.95].map((p) => q(a, p).toFixed(3)).join(" / ");
  console.log(`\n### ${c.id}: ${c.ex}, ${c.n} movements, wants ${def.view}, ${fr.length} readings, ${s(fr.at(-1)!.t)} s`);
  console.log(`- lowest ankle, heel, toe (5 / 50 / 95 %): ${range(fr.map((f) => low(f, 27, 28)))}; ${range(fr.map((f) => low(f, 29, 30)))}; ${range(fr.map((f) => low(f, 31, 32)))}`);
  console.log(`- share of readings: ankle below 0.90 ${Math.round(100 * fr.filter((f) => low(f, 27, 28) > 0.9).length / fr.length)} %; toe below 0.98 ${Math.round(100 * fr.filter((f) => low(f, 31, 32) > 0.98).length / fr.length)} %; an ankle out of frame by the engine's own test ${Math.round(100 * fr.filter((f) => [27, 28].some((i) => outAt(f, i, def.position) !== null)).length / fr.length)} %`);
  console.log(`- weakest presence, ankle / heel / toe (5 %): ${[[27, 28], [29, 30], [31, 32]].map((p) => q(fr.map((f) => Math.min(...p.map((i) => pres(f, i)))), 0.05).toFixed(2)).join(" / ")}`);
  const turn = (f: any) => (def.viewTurn === "trunk" ? trunkTurn(f) : bodyTurn(f)) as number | null, side = (f: any) => { const [l, r] = [f.image[11].x, f.image[12].x]; return l > r; };
  console.log(`- body turn (5 / 50 / 95 %): ${range(fr.map((f) => turn(f) ?? NaN))}; refused by the angle rule ${Math.round(100 * fr.filter((f) => { const t = turn(f); return t !== null && (def.view === "side" ? t < 35 : t > 55); }).length / fr.length)} % of readings; left shoulder on the picture's right ${Math.round(100 * fr.filter(side).length / fr.length)} %`);
  const at = cycles(rawSignal(c.ex, fr), 0).at; if (at.length && at.length < 12) console.log(`- at each movement the points show: ${at.map((t) => { const w = fr.filter((f) => Math.abs(f.t - t) < 700); return `${s(t)} s ankle ${q(w.map((f) => low(f, 27, 28)), 0.5).toFixed(2)}, turn ${q(w.map((f) => turn(f) ?? NaN), 0.1).toFixed(0)}-${q(w.map((f) => turn(f) ?? NaN), 0.9).toFixed(0)}`; }).join("; ")}`);
}
