process.env.NO_MAIN = "1";
const DATA = process.env.KYNEX_DATA ?? "C:/Users/kanch/kynex-lab/data"; // private composites, outside the repository
const { replay } = await import("../../camera/adaptive-replay.ts");
const { readdirSync, readFileSync } = await import("node:fs");
const { gunzipSync } = await import("node:zlib");
const sets = ["identity-2026-12-25/walker", "identity-2026-12-25/same-ex", "hybrid-2026-12-25/A-ke60", "hybrid-2026-12-25/B-ke60"];
const tot: Record<string, any> = {}; const lost: string[] = []; const t0 = performance.now(); let frames = 0;
for (const s of sets) for (const f of readdirSync(`${DATA}/${s}`).filter((x: string) => x.endsWith(".adaptive.json.gz")).sort()) {
  const doc = JSON.parse(gunzipSync(readFileSync(`${DATA}/${s}/${f}`)).toString());
  delete process.env.WR; const a = replay(doc, -4);
  process.env.WR = "2"; const b = replay(doc, -4); delete process.env.WR;
  frames += doc.k;
  for (const [k, r] of [["today", a], ["WR", b]] as const) {
    const t = (tot[k] ??= { wrongM: 0, wrongRepsAll: 0, wrongRepsSwap: 0, wrongFaults: 0, reps: 0, disc: 0, discWrong: 0 });
    t.wrongM += r.scenario === "substitution" ? 0 : r.wrongAngles ?? 0; t.wrongRepsAll += r.wrongReps ?? 0; if (r.scenario === "substitution") t.wrongRepsSwap += r.wrongReps ?? 0;
    t.wrongFaults += r.wrongFaults ?? 0; t.reps += r.reps; t.disc += r.discardedReps ?? 0; t.discWrong += r.discardedWrongReps ?? 0;
  }
  if (["alone", "background", "reflection"].includes(doc.scenario) && b.reps < a.reps) lost.push(`${s.split("/")[1]} ${doc.scenario} ${a.reps}->${b.reps}`);
  if (a.reps !== b.reps || (b.discardedReps ?? 0) > 0) console.log(`${s.split("/")[1]} ${doc.scenario}: reps ${a.reps} -> ${b.reps}, discarded ${b.discardedReps} (wrong-person ${b.discardedWrongReps}); wrong reps ${a.wrongReps} -> ${b.wrongReps}`);
}
console.log(JSON.stringify(tot)); console.log("lost (alone/background/reflection):", lost.join("; ") || "none");
