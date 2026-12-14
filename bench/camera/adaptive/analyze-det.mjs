// DEVELOPMENT DIAGNOSTIC ONLY (lightweight person detector, D-2): per composited scenario, how often each truth person
// (patient, newcomer/reflection) is covered by a detector "person" box (box contains the truth torso centre), against
// the two-person pose baseline (a pose candidate whose torso lies within 0.06 of the truth). Usage: node analyze-det.mjs <dir>
import { readdirSync, readFileSync } from "node:fs";
const [dir] = process.argv.slice(2);
const inBox = (b, p) => p[0] >= b[0] && p[0] <= b[0] + b[2] && p[1] >= b[1] && p[1] <= b[1] + b[3];
const pct = (a, n) => (n ? Math.round(100 * a / n) : null);
const q = (a, p) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null; };
for (const f of readdirSync(dir).filter((x) => x.startsWith("d2-") && x.endsWith(".json")).sort()) {
  const { label, bench: b } = JSON.parse(readFileSync(`${dir}/${f}`, "utf8"));
  if (b?.state !== "done") { console.log(label, "error", b?.error); continue; }
  const T = b.truth, base = b.runs.find((r) => r.V === 0).frames;
  const pP = T.filter((t) => t.patient).length, pO = T.filter((t) => t.others.length).length;
  const row = { scenario: label.slice(3), patientFrames: pP, otherFrames: pO, poseCandidatesMean: +(base.reduce((s, x) => s + x.n, 0) / base.length).toFixed(2), pose2OtherSeenPct: pct(base.filter((x, k) => T[k].others.length && x.n >= 2).length, pO) };
  for (const d of b.dets ?? []) {
    const F = d.frames;
    row[`det${d.thr}`] = { ms50: q(F.map((x) => x.ms), .5), ms95: q(F.map((x) => x.ms), .95), boxesMean: +(F.reduce((s, x) => s + x.boxes.length, 0) / F.length).toFixed(2),
      patientCov: pct(F.filter((x, k) => T[k].patient && x.boxes.some((bx) => inBox(bx, T[k].patient))).length, pP),
      otherCov: pct(F.filter((x, k) => T[k].others.length && T[k].others.every((o) => x.boxes.some((bx) => inBox(bx, o)))).length, pO),
      twoSeparateBoxesPct: pct(F.filter((x, k) => T[k].others.length && T[k].patient && x.boxes.length >= 2).length, T.filter((t) => t.others.length && t.patient).length) };
  }
  console.log(JSON.stringify(row));
}
