import { readFileSync, readdirSync } from "node:fs"; import { gunzipSync } from "node:zlib";
const IDS = ["squat","forward-lunge","calf-raise","single-leg-stance","glute-bridge","neck-rotation","neck-side-bend","chin-tuck","shoulder-flexion","shoulder-abduction","elbow-flexion","shoulder-shrug","forward-bend","side-bend","trunk-rotation"];
async function eng(E: string) { return { ...(await import(`file:///${E}/src/exercises/index.ts`)), ...(await import(`file:///${E}/src/filters.ts`)), ...(await import(`file:///${E}/src/replay.ts`)), ...(await import(`file:///${E}/src/tracker.ts`)) }; }
const A = await eng("D:/dev/kynex-wt/integrated/lib/motion-experimental"), B = await eng("D:/dev/kynex-wt/view/lib/motion-experimental");
function go(M: any, id: string, pfs: number[][]) { const def = M.getExercise(id); const tr = new M.ExerciseTracker(def, { placement: true, framing: M.framingFor(def) }); const sm = new M.PoseSmoother();
  for (const pf of pfs) if (pf.length > 2) tr.update(sm.apply(M.unpackDiagFrame(pf))); const r = tr.finish(); return `${r.reps.filter((x: any) => x.full).length}/${r.reps.filter((x: any) => !x.full).length}/${r.uncertain.length}`; }
const PD = "D:/dev/kynex-fixtures/phone-2026-12-12-physical/"; const files = readdirSync(PD).filter((f) => f.startsWith("session-")).sort((a, b) => +a.match(/run(\d+)/)![1] - +b.match(/run(\d+)/)![1]);
let diff = 0; files.forEach((f, i) => { const pfs = JSON.parse(readFileSync(PD + f, "utf8")).run.frames.filter((x: any) => x.pf).map((x: any) => x.pf); const a = go(A, IDS[i]!, pfs), b = go(B, IDS[i]!, pfs); if (a !== b) { diff++; console.log(IDS[i], a, "->", b); } });
console.log("real 12 Dec runs differing:", diff, "of", files.length);
const ix = JSON.parse(readFileSync("D:/dev/kynex-datasets/index.json", "utf8"));
for (const [id, v] of Object.entries<any>(ix.videos)) { try { const pfs = JSON.parse(gunzipSync(readFileSync(`D:/dev/kynex-datasets/cache/pf/${v.sha}.pf.json.gz`)).toString()).frames; const a = go(A, v.exercise, pfs), b = go(B, v.exercise, pfs); if (a !== b) console.log("video", id, "full/partial/unverified", a, "->", b); } catch {} }
