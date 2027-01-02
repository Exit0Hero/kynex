// Every exercise against every movement of the Liverpool marker recordings, each exercise seen from the side it asks for.
//   node matrix-ulred.ts <ref-ulred folder> S01,S02 [option=false ...]     one JSON line per movement and person: counts[exercise] = [counted, shallow, uncertain, seconds held]
import { EXERCISES } from "../../../lib/motion-experimental/src/exercises/index.ts"; import { count, prepare } from "./confusion.ts"; import { markers, picture, ready } from "./ulred.ts";
export const MOVES = ["ArmRaise", "BicepCurls", "CalfRaise", "ForwardArmRaise", "FrontalChestPress", "FullFrontalSidewaysStep", "HipHoops", "KneeRaise", "KneeRaiseWithOpHandTouch", "LegExtensionBackward", "LegExtensionForward", "MiniSquat", "SeatedArmRaise", "SeatedChestStretch", "SeatedHipMarch", "SeatedLegStretch", "SeatedNeckRotation", "SeatedUpperBodyTwist", "SidewaysBend", "SidewaysLegLift", "SidewaysStep", "SitToStand"];
if (process.argv[1]?.endsWith("matrix-ulred.ts")) {
  const [dir, who, ...opts] = process.argv.slice(2), extra = { rightMovement: true, ...Object.fromEntries(opts.map((o) => { const [k, v] = o.split("="); return [k, v !== "false"]; })) };
  for (const s of who!.split(",")) for (const m of MOVES) {
    const ms = markers(dir!, s, `${m}R3`); if (!ms.length) continue; const made = new Map<string, ReturnType<typeof prepare>>(), seen = (pos: string, a: number) => { const sit = pos === "seated" ? "seated" : "standing", k = sit + a; if (!made.has(k)) made.set(k, prepare(picture(ready(ms, sit), a))); return made.get(k)!; }, counts: Record<string, number[]> = {};
    for (const d of EXERCISES) { // side view: the better of the two sides, as a person would stand with the working side to the camera
      const r = (d.view === "side" ? [90, -90] : [0]).map((a) => count(seen(d.position, a), d, extra)).map((c) => [c.full.length, c.shallow.length, c.unsure, Math.round((c.hold ?? 0) * 10) / 10]).sort((a, b) => b[0]! - a[0]! || b[1]! - a[1]! || b[3]! - a[3]!)[0]!;
      if (r.some((x) => x > 0)) counts[d.id] = r;
    }
    console.log(JSON.stringify({ movement: m, who: s, counts }));
  }
}
