// Direction review, 31 Dec 2026: two or more builds on the SAME recorded landmarks (RECORDED VIDEO). Each build is a source
// folder of this app; its own guard, filter, tracker and exercise rules are used, in the order of its pose.ts. This compares
// the movement logic only: the picture-to-landmark step is shared, so it says nothing about a different pose model.
//   node bench/camera/compare-builds.ts <landmark dir> <map.tsv> <labels.tsv> name=<folder>[=<tracker options json>] ...
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
const [dir, mapPath, labelPath, ...builds] = process.argv.slice(2) as [string, string, string, ...string[]];
const rowsOf = (p: string) => readFileSync(p, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("#")).map((l) => l.split("\t"));
const map = new Map(rowsOf(mapPath).map((r) => [r[0]!, r[1]!])), labels = new Map(rowsOf(labelPath).filter((r) => r[3] !== "report-only").map((r) => [r[0]!, Number(r[1])]));
const table = new Map<string, (number | string)[]>(); const names: string[] = [];
for (const b of builds) {
  const [name, folder, opts] = b.split(/=(.*?)(?:=(.*))?$/s) as [string, string, string | undefined]; names.push(name);
  const load = (p: string): Promise<any> => import(pathToFileURL(join(resolve(folder), p)).href);
  const E = "lib/motion-experimental/src/", W = "artifacts/web/src/lib/";
  const [{ PoseSmoother }, { ExerciseTracker }, { getExercise }, { unpackDiagFrame }, { framingFor }, { SubjectContinuity }, { PoseIntegrity }, { resetDisplay }] =
    await Promise.all([load(E + "filters.ts"), load(E + "tracker.ts"), load(E + "exercises/index.ts"), load(E + "replay.ts"), load(E + "tracker.ts").then((m) => (m.framingFor ? m : load(E + "framing.ts"))), load(W + "subject-continuity.ts"), load(W + "pose-integrity.ts"), load(W + "camera-continuity.ts")]);
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".pf.json.gz")).sort()) {
    const id = f.replace(".pf.json.gz", ""), ex = map.get(id), def = ex ? getExercise(ex) : null; if (!def || !labels.has(id)) continue;
    const j = JSON.parse(gunzipSync(readFileSync(join(dir, f))).toString()) as { frames: number[][]; extra?: Record<string, number[][]> };
    const subject = new SubjectContinuity({ multiple: "continuity" }), integrity = new PoseIntegrity(), sm = new PoseSmoother({ keepUnsmoothed: true });
    const tr = new ExerciseTracker(def, { placement: true, framing: framingFor(def), ...(opts ? JSON.parse(opts) : {}) }); let prev: unknown = null;
    for (const [i, a] of j.frames.entries()) {
      if (a.length <= 1) { subject.select([]); tr.miss?.(); continue; }
      const c = subject.select([unpackDiagFrame(a), ...(j.extra?.[i] ?? []).map((e) => unpackDiagFrame(e))]);
      if (!c || subject.held) { tr.miss?.(); continue; }
      let raw = subject.needsReadiness ? { ...c, reacquired: true } : c;
      if (raw.reacquired) integrity.reset();
      if (resetDisplay(prev, raw, raw.reacquired)) sm.reset();
      prev = { t: raw.t, aspect: raw.aspect }; raw = integrity.apply(raw); tr.update(sm.apply(raw));
    }
    const res = tr.finish(); (table.get(id) ?? table.set(id, []).get(id)!).push(res.reps.filter((r: { full: boolean }) => r.full).length, res.reps.length);
  }
}
const ids = [...table.keys()], L = (i: string) => labels.get(i)!;
console.log(`# Builds on the same recordings (RECORDED VIDEO, ${ids.length} labelled clips, ${ids.reduce((s, i) => s + L(i), 0)} real movements)\n\n| Build | Clips counted exactly (full reps) | Total error | Missed | Invented | Counting every attempt: exact / error |\n|---|---|---|---|---|---|`);
names.forEach((n, k) => { const d = ids.map((i) => Number(table.get(i)![2 * k]) - L(i)), a = ids.map((i) => Number(table.get(i)![2 * k + 1]) - L(i)); const s = (x: number[]) => x.reduce((p, q) => p + q, 0);
  console.log(`| ${n} | ${d.filter((x) => !x).length} of ${ids.length} | ${s(d.map(Math.abs))} | ${s(d.map((x) => Math.max(0, -x)))} | ${s(d.map((x) => Math.max(0, x)))} | ${a.filter((x) => !x).length} / ${s(a.map(Math.abs))} |`); });
console.log(`\n| Clip | Label | ${names.join(" | ")} |\n|---|---|${names.map(() => "---|").join("")}`);
for (const i of ids) if (names.some((_, k) => table.get(i)![2 * k] !== L(i))) console.log(`| ${i} | ${L(i)} | ${names.map((_, k) => `${table.get(i)![2 * k]} (${table.get(i)![2 * k + 1]})`).join(" | ")} |`);
