// DEVELOPMENT ONLY (23 Dec 2026): per clip, how often subject selection (SubjectContinuity) delivered a frame, and why it
// withheld the others (lastDecision/lastReason). usage: node bench/camera/subject-why.ts <clip.pf.json.gz>...
import { readFileSync } from "node:fs"; import { gunzipSync } from "node:zlib";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
for (const p of process.argv.slice(2)) {
  const j = JSON.parse(gunzipSync(readFileSync(p)).toString()) as { frames: number[][] };
  const s = new SubjectContinuity({ multiple: "continuity" }) as any, c = new Map<string, number>();
  for (const a of j.frames) { if (a.length <= 1) { s.select([]); continue; } const r = s.select([unpackDiagFrame(a)]); const k = r ? "delivered" : `${s.lastDecision ?? ""}/${s.lastReason ?? ""}`; c.set(k, (c.get(k) ?? 0) + 1); }
  console.log(p.split(/[\\/]/).pop(), JSON.stringify([...c]));
}

