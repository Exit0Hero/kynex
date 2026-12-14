/**
 * DEVELOPMENT-ONLY P7.7 evaluation, protocol registered BEFORE implementation in
 * bench/results/2026-12-10-mobile/CRITERIA.md. Can the hand model's wrist (an independent detector, already running in
 * hands / extended modes) catch WRONG POSE WRISTS?
 *   Streams: recorded Phase 6 offline runs with pose AND hand model on the same frames (squats-both-roi, pose1-both-roi),
 *   native timing (squats 5 fps, pose1 30 fps). 10 seeded schedules; 10% of frames get a pose-wrist displacement of
 *   0.5-2.0 forearm lengths in a random direction; hand outputs untouched.
 *   B = JointJumpGuard (adaptive, Phase 4) on the corrupted stream: wrist flagged when listed as jumped.
 *   R = candidate: each hand is assigned to a side by its distance from that side's ELBOW (the corrupted wrist plays no
 *       part), then the pose wrist is flagged when the hand model's wrist is > 0.35 forearm lengths from it.
 *   Ground truth for identity: the side the hand attaches to on the CLEAN stream (Phase 6 graph rules).
 *   node bench/regional/recovery.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { JointJumpGuard, extended as X } from "../../lib/motion-experimental/src/index.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
type Px = [number, number, number];
interface Run { size: [number, number]; frames: { pose: Px[] | null; regional: { kind: string; hands?: { image: Px[]; handedness: string; score: number }[] }[] }[] }
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const SIDES = [["left", 15, 13], ["right", 16, 14]] as const;

/** Candidate R on one frame: flagged sides (wrist suspected) and the side each hand was assigned to. */
export function regionalWristCheck(pose: PoseFrame, hands: { image: { x: number; y: number }[] }[], forearm: Record<"left" | "right", number>, W: number, H: number, strict = false) {
  const flagged: ("left" | "right")[] = [], assigned: ("left" | "right" | null)[] = [];
  const used = new Set<string>();
  for (const h of hands) {
    const hw = h.image[0]!;
    // Attempt 2 (strict): the graph's own size rule (>= 40 px hand box) and an unambiguous side (other elbow >= 1.5x worse).
    if (strict) { const xs = h.image.map((q) => q.x * W), ys = h.image.map((q) => q.y * H); if (Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) < 40) { assigned.push(null); continue; } }
    const ratios: { s: "left" | "right"; r: number }[] = [];
    let best: { s: "left" | "right"; r: number } | null = null;
    for (const [s, , e] of SIDES) {
      const el = pose.image[e]; if (!el || (el.visibility ?? 1) < 0.5 || used.has(s) || !forearm[s]) continue;
      const r = Math.hypot((hw.x - el.x) * W, (hw.y - el.y) * H) / forearm[s];
      ratios.push({ s, r });
      if (r >= 0.5 && r <= 1.6 && (!best || Math.abs(r - 1) < Math.abs(best.r - 1))) best = { s, r };
    }
    if (strict && best) { const other = ratios.find((x) => x.s !== best!.s); if (other && Math.abs(other.r - 1) < 1.5 * Math.abs(best.r - 1) + 0.3) best = null; }
    assigned.push(best?.s ?? null);
    if (!best) continue;
    used.add(best.s);
    const wi = best.s === "left" ? 15 : 16, pw = pose.image[wi]!;
    if (Math.hypot((hw.x - pw.x) * W, (hw.y - pw.y) * H) / forearm[best.s] > 0.35) flagged.push(best.s);
  }
  return { flagged, assigned };
}

const lines: string[] = [];
const L = (s = "") => lines.push(s);
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "–");
L("# P7.7 regional-assisted wrist checking (protocol registered first; recorded development streams; 10 seeded schedules)");
L();
L("| Stream | Frames x schedules | Injected wrist errors | B accepted (guard) | R accepted (hand check) | B+R accepted | Injected with a hand on that side | R false rejections (clean wrists) | B false rejections | Identity errors (R side != clean side) | R overhead per frame |");
L("|---|---|---|---|---|---|---|---|---|---|---|");
const summary: Record<string, unknown> = {};
for (const strict of [false, true]) for (const [name0, file, fps] of [["squat (5 fps)", "squats-both-roi", 5], ["dance (30 fps)", "pose1-both-roi", 30]] as const) {
  const name = `${strict ? "R2 (attempt 2)" : "R (attempt 1)"}, ${name0}`;
  const run = JSON.parse(readFileSync(join(here, "..", "out", "regional", `${file}.json`), "utf8")) as Run;
  const [W, H] = run.size;
  const frames = run.frames.filter((f) => f.pose);
  const toPose = (p: Px[], t: number): PoseFrame => ({ t, aspect: W / H, image: p.map((q) => ({ x: q[0] / W, y: q[1] / H, z: 0, visibility: q[2] })), world: p.map((q) => ({ x: q[0] / W, y: q[1] / H, z: 0, visibility: q[2] })) });
  const handsOf = (f: Run["frames"][number]) => (f.regional.find((r) => r.kind === "mp-hand")?.hands ?? []).map((h) => ({ image: h.image.map((q) => ({ x: q[0] / W, y: q[1] / H, z: q[2] })), handedness: h.handedness as "Left" | "Right", score: h.score, world: null }));
  // Forearm length per side: median over clean frames (a per-session calibration a live system could do the same way).
  const fl = (s: number, e: number) => { const v = frames.map((f) => Math.hypot(f.pose![s]![0] - f.pose![e]![0], f.pose![s]![1] - f.pose![e]![1])).sort((a, b) => a - b); return v[v.length >> 1]!; };
  const forearm = { left: fl(15, 13), right: fl(16, 14) };
  // Clean-stream identity (Phase 6 attachment rules).
  const cleanSide = frames.map((f, i) => X.attachHands(handsOf(f), toPose(f.pose!, i), false, W / H, { minVisibility: 0.5, attachForearms: 0.8 }).map((a) => a.side));
  let inj = 0, accB = 0, accR = 0, accBR = 0, withHand = 0, clean = 0, frR = 0, frB = 0, idErr = 0, idN = 0, costMs = 0, nFrames = 0;
  for (let sched = 0; sched < 10; sched++) {
    const r = rng(1000 + sched);
    const guard = new JointJumpGuard({ adaptive: true });
    frames.forEach((f, i) => {
      const t = Math.round((i * 1000) / fps);
      const p = toPose(f.pose!, t);
      let injSide: "left" | "right" | null = null;
      if (r() < 0.1) {
        injSide = r() < 0.5 ? "left" : "right";
        const wi = injSide === "left" ? 15 : 16, mag = (0.5 + 1.5 * r()) * forearm[injSide], ang = r() * 2 * Math.PI;
        p.image[wi] = { ...p.image[wi]!, x: p.image[wi]!.x + (Math.cos(ang) * mag) / W, y: p.image[wi]!.y + (Math.sin(ang) * mag) / H };
      }
      const g = guard.apply(p);
      const t0 = performance.now();
      const R = regionalWristCheck(p, handsOf(f), forearm, W, H, strict);
      costMs += performance.now() - t0; nFrames++;
      R.assigned.forEach((s, k) => { const c = cleanSide[i]![k]; if (s && c) { idN++; if (s !== c) idErr++; } });
      for (const [s, wi] of [["left", 15], ["right", 16]] as const) {
        const bFlag = g.jumped.includes(wi), rFlag = R.flagged.includes(s);
        if (injSide === s) {
          inj++; if (!bFlag) accB++; if (!rFlag) accR++; if (!bFlag && !rFlag) accBR++;
          if (R.assigned.includes(s)) withHand++;
        } else { clean++; if (rFlag) frR++; if (bFlag) frB++; }
      }
    });
  }
  summary[name] = { inj, accB: accB / inj, accR: accR / inj, accBR: accBR / inj, withHand: withHand / inj, frR: frR / clean, frB: frB / clean, idErr };
  L(`| ${name} | ${frames.length} x 10 | ${inj} | ${pct(accB, inj)} | ${pct(accR, inj)} | ${pct(accBR, inj)} | ${pct(withHand, inj)} | ${pct(frR, clean)} | ${pct(frB, clean)} | ${idErr} / ${idN} | ${(costMs / nFrames * 1000).toFixed(1)} µs |`);
}
L();
L("Attempt 2 (after attempt 1 failed): same 0.35 threshold (not re-tuned); adds the graph's own 40 px hand-size rule and requires an unambiguous side (the other elbow fits at least 1.5x worse).");
L("Registered pass condition: R acceptance <= 50% of B's on the same streams AND R false rejections <= 2% of clean wrists AND no identity errors. Repetition precision / recall: not applicable on these streams (no wrist-driven repetition exercise in the recorded data); not measured.");
const verdicts = Object.entries(summary).map(([k, v]) => { const s = v as { accB: number; accR: number; frR: number; idErr: number }; return `${k}: ${s.accR <= 0.5 * s.accB && s.frR <= 0.02 && s.idErr === 0 ? "PASS" : "FAIL"} (R/B acceptance ${(s.accR / Math.max(1e-9, s.accB)).toFixed(2)}, false rejections ${(100 * s.frR).toFixed(1)}%, identity errors ${s.idErr})`; });
L(); L(`Verdict per stream: ${verdicts.join("; ")}.`);
writeFileSync(join(here, "..", "results", "2026-12-10-mobile", "p7-7-recovery.md"), lines.join("\n"));
console.log(lines.join("\n"));
