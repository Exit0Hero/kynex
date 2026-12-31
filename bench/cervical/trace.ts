// DEVELOPMENT ONLY: one recording, twice a second. node bench/cervical/trace.ts <clips-x.json> <movement> <face|flat>
import { readFileSync } from "node:fs";
import { CervicalEngine, cervicalConfig, frontalOf, headFromFaceMatrix, toAngles, torsoOf, type CervicalMovement } from "../../lib/motion-experimental/src/cervical/index.ts";
import { PoseSmoother } from "../../lib/motion-experimental/src/filters.ts";
const [file, move, how] = process.argv.slice(2);
const pt = (v: number[]) => ({ x: v[0]!, y: v[1]!, z: v[2]!, visibility: v[3]! });
const e = new CervicalEngine(cervicalConfig(move as CervicalMovement)), sm = new PoseSmoother();
const n = (v: number | null | undefined) => (v === null || v === undefined ? "   -" : v.toFixed(0).padStart(4));
let k = 0, reps = 0;
for (const x of JSON.parse(readFileSync(file!, "utf8"))) {
  const f = x.i ? sm.apply({ t: x.t, aspect: x.a, image: x.i.map(pt), world: x.w.map(pt) }) : null, q = x.m ? headFromFaceMatrix(x.m) : null;
  const l = e.update(f, how === "face" ? { head: q } : {}, x.t);
  if (l.phase === "calibration-invalid") { console.log((x.t / 1000).toFixed(1), "neutral lost"); e.recalibrate(); }
  const t = f && torsoOf(f), h = q && toAngles(q);
  if (k++ % 6 === 0 || e.repetitions.length !== reps) console.log((x.t / 1000).toFixed(1).padStart(5), "torso r/p/y", n(t?.roll), n(t?.pitch), n(t?.yaw), "| face r/p/y", n(h?.roll), n(h?.pitch), n(h?.yaw), "| ears", n(f && frontalOf(f)?.ears), "|", l.phase, l.problem ?? "", n(l.angle), e.repetitions.length !== reps ? `REP ${JSON.stringify(e.repetitions.at(-1)!.romDegrees)} ${e.repetitions.at(-1)!.confidence.reasons}` : "");
  reps = e.repetitions.length;
}
