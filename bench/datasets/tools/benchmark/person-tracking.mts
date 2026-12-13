// Person-tracking layer benchmark: runs the LIVE experimental selection code (artifacts/web/src/lib/subject-continuity.ts,
// continuity policy as in EXPERIMENTAL_SWITCHES) over converted sequences, one candidate per frame. Measures whether the
// layer keeps a single genuine person available. Identity switches are NOT reported: no dataset here has multi-person
// identity labels.   npx tsx person-tracking.mts <kynexRepo> <pf dir>
import { readdirSync, readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib";
import * as M from "./metrics.mts";
const [REPO = "D:/dev/kynex-wt/integrated", DIR = "D:/dev/kynex-datasets/derived/ui-prmd"] = process.argv.slice(2);
const { SubjectContinuity } = await import(`file:///${REPO}/artifacts/web/src/lib/subject-continuity.ts`);
const { unpackDiagFrame } = await import(`file:///${REPO}/lib/motion-experimental/src/replay.ts`);
const out: string[] = []; let tot = 0, acc = 0;
for (const f of readdirSync(DIR).filter((x) => x.endsWith(".pf.json.gz")).sort()) {
  const d = JSON.parse(gunzipSync(readFileSync(`${DIR}/${f}`)).toString());
  const g = new SubjectContinuity({ multiple: "continuity" });
  const t: number[] = [], obs: boolean[] = [], reasons: Record<string, number> = {};
  for (const p of d.frames) { const fr = unpackDiagFrame(p); const sel = g.select([fr]); t.push(fr.t); obs.push(!!sel); reasons[g.lastReason] = (reasons[g.lastReason] ?? 0) + 1; }
  const a = M.availability(t, obs, 1000); tot += obs.length; acc += obs.filter(Boolean).length;
  if (a.share < 0.99) out.push(`${f}: available ${(100 * a.share).toFixed(1)} %, gaps ${a.gaps}, reasons ${JSON.stringify(reasons)}`);
}
console.log(`sequences ${readdirSync(DIR).filter((x) => x.endsWith(".pf.json.gz")).length}, frames ${tot}, delivered ${(100 * acc / tot).toFixed(2)} %`);
console.log(out.length ? out.join("\n") : "every sequence >= 99 % delivered");
