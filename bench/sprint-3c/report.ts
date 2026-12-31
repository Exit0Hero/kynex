/** Sprint 3C: the rules of docs/sprint-3c/ACCEPTANCE-CRITERIA.md applied to one run's JSON files. */
import { existsSync, readFileSync } from "node:fs";
const [, , D, title] = process.argv; const EX = ["squat", "shoulder-abduction", "marching"], U = ["U1", "U2"];
type Row = Record<string, any>;
const get = (f: string): Row[] => (existsSync(`${D}/${f}.json`) ? JSON.parse(readFileSync(`${D}/${f}.json`, "utf8")) : []);
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))]! : NaN; };
const sum = (r: Row[], k: string) => r.reduce((a, x) => a + x[k], 0), pc = (a: number, b: number) => (100 * a) / Math.max(1, b);
const out = [`# Sprint 3C study, seeds ${title} (SIMULATED)`, "", "| Rule | Case | Result | Limit | |", "|---|---|---|---|---|"];
const row = (r: string, c: string, v: string, l: string, b: boolean | null) => out.push(`| ${r} | ${c} | ${v} | ${l} | ${missing(c, r) ? "**NO DATA**" : b === null ? "reported" : b ? "pass" : "**FAIL**"} |`);
/** A rule judged on an empty file is not a pass. */
function missing(c: string, r: string): boolean {
  const part = r === "3C-1" || r === "3C-2" ? "still" : r === "3C-3" ? "detect" : r === "3C-4" ? "views" : r === "3C-5" ? "repeat" : "";
  const ex = EX.filter((e) => c.startsWith(e));
  return !!part && (ex.length ? ex : r === "3C-3" ? EX.slice(0, 2) : EX).some((e) => !get(`${part}-${e}`).length);
}
const unseen = get("still-squat").some((r) => U.includes(r.set));
for (const e of EX) {
  const s = get(`still-${e}`), st = s.filter((r) => r.rule === "still"), a = (10 * sum(st, "eps")) / sum(st, "min"), d = s.filter((r) => r.rule === "doubt");
  row("3C-1", `${e}, still person`, `${a.toFixed(2)} per 10 min (${sum(st, "eps")} in ${sum(st, "min").toFixed(0)} min; ${st.map((r) => `${r.set} ${((10 * r.eps) / r.min).toFixed(1)}`).join(", ")})`, "1", a <= 1);
  row("3C-1", `${e}, doubt or loss`, `${sum(d, "bad")} of ${sum(d, "n")}`, "0", sum(d, "bad") === 0);
}
if (unseen) { const s = EX.flatMap((e) => get(`still-${e}`)).filter((r) => r.rule === "still" && U.includes(r.set)), a = (10 * sum(s, "eps")) / sum(s, "min"); row("3C-1", "unseen sets only, all exercises", `${a.toFixed(2)} per 10 min`, "1", a <= 1); }
for (const e of EX.slice(1)) { const s = get(`still-${e}`).filter((r) => r.rule === "resting"), a = (10 * sum(s, "rel")) / sum(s, "min"); row("3C-2", `${e}, resting side`, `${a.toFixed(2)} per 10 min (${sum(s, "rel")} in ${sum(s, "min").toFixed(0)} min)`, "1", a <= 1); }
{
  const all = EX.slice(0, 2).flatMap((e) => get(`detect-${e}`)), er = all.flatMap((r) => r.errs);
  row("3C-3", "found, squat and arm raise", `${pc(sum(all, "found"), sum(all, "n")).toFixed(1)} %`, "95 %", pc(sum(all, "found"), sum(all, "n")) >= 95);
  row("3C-3", "range error, median / 95th", `${q(er, 0.5).toFixed(2)} / ${q(er, 0.95).toFixed(2)} deg`, "1.7 / 7.5", q(er, 0.5) <= 1.7 && q(er, 0.95) <= 7.5);
  for (const e of EX) for (const p of [...new Set(get(`detect-${e}`).map((r) => r.peak))]) {
    const s = get(`detect-${e}`).filter((r) => r.peak === p), x = s.flatMap((r) => r.errs), f = pc(sum(s, "found"), sum(s, "n"));
    row("3C-3", `${e} ${p} deg`, `${f.toFixed(1)} %; error ${q(x, 0.5).toFixed(1)} / ${q(x, 0.95).toFixed(1)}`, "90 %", e === "marching" ? null : f >= 90);
  }
}
for (const e of EX) {
  const v = get(`views-${e}`), s = v.filter((r) => ["occlusion", "combined"].includes(r.set)), rate = (r: Row[]) => pc(sum(r, "beyond"), sum(r, "kept")).toFixed(1);
  const by = (k: string, x: string) => rate(s.filter((r) => r[k] === x));
  row("3C-4", `${e}, beyond band`, `${rate(s)} % (occlusion ${by("set", "occlusion")}, combined ${by("set", "combined")}; slow ${by("speed", "slow")}, normal ${by("speed", "normal")}, fast ${by("speed", "fast")})`, "5 %", pc(sum(s, "beyond"), sum(s, "kept")) <= 5);
  row("3C-4", `${e}, kept share`, `${pc(sum(s, "kept"), sum(s, "matched")).toFixed(1)} % of ${sum(s, "matched")} matched, ${sum(s, "labelled")} performed; hidden included ${sum(v, "hiddenIn")}`, "74 %; 0", pc(sum(s, "kept"), sum(s, "matched")) >= 74 && sum(v, "hiddenIn") === 0);
  if (unseen) row("3C-4", `${e}, unseen sets`, `${rate(v.filter((r) => U.includes(r.set)))} % beyond band`, "-", null);
}
const MDC: Record<string, number> = { squat: 4.5, "shoulder-abduction": 23, marching: 17.5 }, IC: Record<string, number> = { squat: 16.7, "shoulder-abduction": 3.8, marching: 2.6 };
for (const e of EX) {
  const s = get(`repeat-${e}`), f = pc(sum(s, "fc"), sum(s, "n")), who = (w: string) => { const r = s.filter((x) => x.who === w); return pc(sum(r, "fc"), sum(r, "n")).toFixed(1); };
  row("3C-5", `${e}, false change`, `${f.toFixed(1)} % (${sum(s, "fc")} of ${sum(s, "n")}; full ${who("full")}, limited ${who("limited")})`, "5 %", f <= 5);
  const d = s.flatMap((r) => r.diffs) as number[], m = d.reduce((a, b) => a + b, 0) / d.length, sd = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / (d.length - 1)), mdc = Math.ceil(2 * 1.96 * sd) / 2;
  row("3C-5", `${e}, smallest detectable change`, `${mdc.toFixed(1)} deg`, `${MDC[e]}`, mdc <= MDC[e]!);
  const c = get(`change-${e}`); if (c.length) { const h = pc(sum(c, "fc"), sum(c, "n")); row("3C-5", `${e}, true change of ${c[0]!.change} deg found`, `${h.toFixed(1)} %`, "80 %", h >= 80); }
  const i = pc(sum(s, "ic"), sum(s, "n")); row("3C-5", `${e}, insufficient confidence`, `${i.toFixed(1)} %`, `${(IC[e]! + 2).toFixed(1)} %`, i <= IC[e]! + 2);
}
const arm = get("arm");
if (arm.length) {
  const names = ["depth", "shoulder and hip wobble", "hidden joints", "other"], W = [6, 2, 2, 6];
  const halves = ["A", "B"].map((h) => {
    const rs = arm.filter((r) => r.half === h), v = (rs[0]!.mse as number[]).map((_, i) => rs.reduce((a, r) => a + r.mse[i], 0) / rs.length), w = [0, 0, 0, 0];
    for (let i = 0; i < 4; i++) for (let m = 0; m < 16; m++) if (!(m & (1 << i))) w[i]! += (W[[0, 1, 2, 3].filter((j) => m & (1 << j)).length]! / 24) * (v[m | (1 << i)]! - v[m]!);
    const tot = v[15]! - v[0]!;
    return { share: w.map((x) => (100 * x) / tot), overlap: (100 * ([1, 2, 4, 8].reduce((a, m) => a + v[m]! - v[0]!, 0) - tot)) / tot };
  });
  const [A, B] = halves as [(typeof halves)[0], (typeof halves)[0]], gap = Math.max(...names.map((_, i) => Math.abs(A.share[i]! - B.share[i]!)));
  row("3C-6a", "error shares, half A | half B", `${names.map((n, i) => `${n} ${A.share[i]!.toFixed(0)} | ${B.share[i]!.toFixed(0)}`).join("; ")}; overlap ${A.overlap.toFixed(0)} | ${B.overlap.toFixed(0)} %; largest gap ${gap.toFixed(1)}`, "5 points", gap <= 5);
  for (const f of [15, 30]) { const e = arm.filter((r) => r.fps === f).flatMap((r) => r.errs) as number[]; row("3C-6b", `reliable arm raises, combined set, ${f} fps`, `median ${q(e, 0.5).toFixed(2)}, 95th ${q(e, 0.95).toFixed(2)} deg`, "7.5", q(e, 0.95) <= 7.5); }
}
console.log(out.join("\n"));
