// The camera's side of the human-count validation: every attempt with its times, from the frozen engine. Written BEFORE any human count exists.
//   node bench/human-count/export-camera.ts <config.json as for movement-audit.ts> <out.json>
// Downloaded clips: both arms moving together are one movement. Owner's recordings: each arm and leg counts, as the exercise card tells the counters.
import { readFileSync, writeFileSync } from "node:fs";
import { loadSet, run } from "../camera/movement-audit.ts";
import { together } from "../camera/scorecards.ts";
const cfg = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const out = (["downloaded", "owner"] as const).flatMap((set, i) => loadSet(cfg.sets[i]).map((c) => { const r = run(c.ex, c.input), t0 = c.input[0]!.t, a = set === "downloaded" ? together(r.attempts) : r.attempts;
  return { id: c.id, set, exercise: c.ex, started: r.startedAt !== null, attempts: a.map((x) => ({ start: Math.round(x.start - t0) / 1000, end: Math.round(x.end - t0) / 1000, kind: x.kind })) }; }));
writeFileSync(process.argv[3]!, JSON.stringify(out, null, 1) + "\n"); console.log(`${out.length} recordings, ${out.reduce((n, c) => n + c.attempts.length, 0)} attempts`);
