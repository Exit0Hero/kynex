/**
 * DEVELOPMENT-ONLY analysis of bench/out/regional/*.json (Phase 6 regional models). Runs the REAL fusion graph
 * (lib/motion-experimental extended) over the recorded model outputs, so attachment, deduplication, size rules and
 * counts are exactly the app's. Reference for the hand video: Google's own expected outputs (asl_hand.full.json),
 * which are MODEL outputs (agreement, not accuracy). Writes bench/results/2026-12-10-extended/regional-models.md.
 *   node bench/regional/analyse.ts
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { extended as X } from "../../lib/motion-experimental/src/index.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, "..", "out", "regional");
const dev = join(here, "..", "..", "artifacts", "web", "public", "zz-devdata");
type Px = [number, number, number];
interface Run { set: string; kind: string; size: [number, number]; loadMs: Record<string, number>; peakRssMB: number; heapMB: number | null; error?: string; frames: { primaryMs: number | null; pose: Px[] | null; regional: { kind: string; inferMs: number; hands?: { image: Px[]; world: Px[] | null; handedness: string; score: number }[]; face?: { image: Px[]; matrix: number[] | null } | null }[]; skipped?: string[] }[] }
const load = (n: string): Run | null => (existsSync(join(out, `${n}.json`)) ? JSON.parse(readFileSync(join(out, `${n}.json`), "utf8")) : null);
const q = (v: number[], p: number) => { const s = v.filter(Number.isFinite).sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]! : NaN; };
const f1 = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d) : "–");
const pct = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : "–");
const lines: string[] = [];
const L = (s = "") => lines.push(s);

// ---- 1. Hand model vs Google's reference on the hand video and its augmentations -----------------------------------
const ref: Px[][] = JSON.parse(readFileSync(join(dev, "asl_hand.full.json"), "utf8"));
const meta = JSON.parse(readFileSync(join(dev, "augment-meta.json"), "utf8")) as { aslFrames: number[]; scale: [number, number]; exit: Record<string, { dx: number; exitDx: number }> };
const [SX, SY] = meta.scale;
const W0 = 360, H0 = 628;
const refFor = (set: string, k: number): [number, number][] | null => {
  const i = set === "asl" ? k : meta.aslFrames[k]!;
  let R = ref[i]!.map((p) => [p[0] * SX, p[1] * SY] as [number, number]);
  const sc = /scale(\d+)/.exec(set);
  if (sc) { const s = Number(sc[1]) === 12 ? 0.125 : Number(sc[1]) / 100; const w = Math.max(1, Math.floor(W0 * s)), h = Math.max(1, Math.floor(H0 * s)); R = R.map(([x, y]) => [Math.floor((W0 - w) / 2) + x * (w / W0), Math.floor((H0 - h) / 2) + y * (h / H0)]); }
  if (set === "asl-exit") { const dx = meta.exit[String(k)]!.exitDx; R = R.map(([x, y]) => [x + dx, y]); if (R.every(([x]) => x > W0)) return null; }
  return R;
};
L("# Phase 6 regional models on development inputs (10 Dec 2026)");
L();
L("Models: MediaPipe Hand Landmarker and Face Landmarker (task bundles unmodified per ptmaker-vision-models@1.1.0, Apache-2.0), running in the app's regional worker, CPU (XNNPACK), headless Chrome on the 2-core sandbox (NOT a phone). RTMW and Holistic: not executed (assets unreachable).");
L();
L("## Hand model vs Google's reference output (asl_hand, one hand, 360x628) and robustness sets");
L();
L("Reference = Google's expected output for this video (a model output: agreement, not accuracy). Error = landmark distance / reference hand-box diagonal. 'Visible' = frames where the reference hand is inside the image.");
L();
L("| Set | Frames | Hand visible | Detected (of visible) | False detections (hand out of frame) | Median error | p95 error | Handedness label stable | Median hand size px | Kept by the size rule (>= 40 px) | Infer med / p95 ms |");
L("|---|---|---|---|---|---|---|---|---|---|---|");
const handSets = ["asl-hand-full", "asl-occl-hand", "asl-blur-hand", "asl-scale50-hand", "asl-scale25-hand", "asl-scale12-hand", "asl-exit-hand"];
const summary: Record<string, unknown> = {};
for (const n of handSets) {
  const r = load(n); if (!r) { L(`| ${n} | not run |`); continue; }
  let vis = 0, det = 0, fp = 0, kept = 0; const err: number[] = [], sizes: number[] = [], labels: Record<string, number> = {};
  r.frames.forEach((f, k) => {
    const R = refFor(r.set, k);
    const h = f.regional[0]?.hands?.[0];
    if (!R) { if (h) fp++; return; }
    vis++;
    if (!h) return;
    det++; labels[h.handedness] = (labels[h.handedness] ?? 0) + 1;
    const xs = R.map((p) => p[0]), ys = R.map((p) => p[1]);
    const size = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    h.image.forEach((p, j) => err.push(Math.hypot(p[0] - R[j]![0], p[1] - R[j]![1]) / size));
    const hx = h.image.map((p) => p[0]), hy = h.image.map((p) => p[1]);
    const hs = Math.hypot(Math.max(...hx) - Math.min(...hx), Math.max(...hy) - Math.min(...hy));
    sizes.push(hs); if (hs >= 40) kept++;
  });
  const top = Math.max(0, ...Object.values(labels));
  const inf = r.frames.flatMap((f) => f.regional.map((x) => x.inferMs));
  summary[n] = { vis, det, fp, medErr: q(err, 0.5), p95Err: q(err, 0.95) };
  L(`| ${r.set} | ${r.frames.length} | ${vis} | ${det} (${pct(det, vis)}) | ${fp} | ${pct(q(err, 0.5), 1)} | ${pct(q(err, 0.95), 1)} | ${pct(top, det)} | ${f1(q(sizes, 0.5), 0)} | ${kept} | ${f1(q(inf, 0.5))} / ${f1(q(inf, 0.95))} |`);
}
L();

// ---- 2. Hands crossing (two hands, no body) -------------------------------------------------------------------------
const cross = load("hands-cross-hand");
if (cross) {
  let both = 0, one = 0, none = 0, flips = 0, distinct = 0; let prev: string | null = null;
  const sides: string[] = [];
  cross.frames.forEach((f) => {
    const hs = f.regional[0]?.hands ?? [];
    if (hs.length >= 2) both++; else if (hs.length === 1) one++; else none++;
    if (hs.length >= 2 && hs[0]!.handedness !== hs[1]!.handedness) distinct++;
    // The STATIC left image hand: the detection whose wrist is nearest x ~ 130 px (it never moves).
    const st = hs.map((h) => ({ h, d: Math.abs(h.image[0]![0] - 130) })).sort((a, b) => a.d - b.d)[0]?.h;
    const lab = st?.handedness ?? null;
    if (lab && prev && lab !== prev) flips++;
    if (lab) prev = lab;
    sides.push(lab ?? "-");
    // and what the fusion graph does with them (no body: side from the label, duplicates rejected)
  });
  L("## Hands crossing (hands.jpg: right hand slides across the left, 24 frames, full frame, numHands 2)");
  L();
  L(`Two hands detected on ${both}/24 frames, one on ${one}, none on ${none}; the two labels differ on ${distinct} of the two-hand frames; the static hand's handedness label changed ${flips} times. In the app, body tracking decides the side (pose wrists); without a body (close-up) the label is used and a duplicate side is rejected (unit-tested).`);
  L();
  summary.cross = { both, one, none, distinct, flips };
}

// ---- 3. Whole-body videos: what the fusion graph makes of pose + hands + face ----------------------------------------
const toPose = (p: Px[], W: number, H: number, t: number): PoseFrame => ({ t, aspect: W / H, image: p.map((q) => ({ x: q[0] / W, y: q[1] / H, z: 0, visibility: q[2] })), world: p.map(() => ({ x: NaN, y: NaN, z: NaN })) });
L("## Whole-body development videos: primary pose + regional models through the fusion graph");
L();
L("Hands and face are cropped around this person's pose landmarks (ROI), then attached by the graph (hand on a pose wrist within 0.8 forearm; face nose within 0.5 shoulder width), size rules applied (hand >= 40 px diagonal, eye distance >= 14 px). 'Unique detected now' counts identifiers, never a point twice.");
L();
L("| Run | Frames with a body | Hands attached (L / R, % of body frames) | Too small | Rejected (not this person) | Handedness label agreed with pose side | Face attached | Face too small | Unique detected identifiers per frame (median / max) | of which beyond the 33-point pose model (median / max) | Hand-wrist vs pose-wrist (median px) | Face-nose vs pose-nose (median px) |");
L("|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const n of ["pose1-both-roi", "squats-both-roi", "pose1-hand-full"]) {
  const r = load(n); if (!r) continue;
  const [W, H] = r.size;
  const g = new X.AnatomyGraph();
  let body = 0, hl = 0, hr = 0, small = 0, rej = 0, agree = 0, attachedTotal = 0, face = 0, faceSmall = 0;
  const uniq: number[] = [], beyond: number[] = [], wristD: number[] = [], noseD: number[] = [];
  r.frames.forEach((f, i) => {
    if (!f.pose) return;
    body++;
    const t = i * 33;
    const pose = toPose(f.pose, W, H, t);
    const hr0 = f.regional.find((x) => x.kind === "mp-hand"), fr0 = f.regional.find((x) => x.kind === "mp-face");
    const hands: X.HandInput | null = hr0 ? { t, mirrored: false, hands: (hr0.hands ?? []).map((h) => ({ image: h.image.map((p) => ({ x: p[0] / W, y: p[1] / H, z: p[2] })), world: h.world?.map((p) => ({ x: p[0], y: p[1], z: p[2] })) ?? null, handedness: h.handedness as "Left" | "Right", score: h.score })) } : null;
    const faceIn: X.FaceInput | null = fr0 ? { t, image: fr0.face ? fr0.face.image.map((p) => ({ x: p[0] / W, y: p[1] / H, z: p[2] })) : null, matrix: fr0.face?.matrix ?? null } : null;
    const s = g.update({ t, frameW: W, frameH: H, pose, hands, face: faceIn });
    s.hands.forEach((a, k) => {
      if (a.method === "rejected") { rej++; return; }
      attachedTotal++; if (a.handednessAgrees) agree++;
      if (a.side === "left") hl++; else hr++;
      const st = s.points.get(`hand.${a.side}_index_tip`)!.status;
      if (st === "too-small") small++;
      const hw = hands!.hands[k]!.image[0]!, pw = pose.image[a.side === "left" ? 15 : 16]!;
      wristD.push(Math.hypot((hw.x - pw.x) * W, (hw.y - pw.y) * H));
    });
    if (s.face?.attached && faceIn?.image) { face++; if (s.points.get("face.chin")!.status === "too-small") faceSmall++; const fn = faceIn.image[1]!, pn = pose.image[0]!; noseD.push(Math.hypot((fn.x - pn.x) * W, (fn.y - pn.y) * H)); }
    uniq.push(s.counts.detected); beyond.push(s.counts.beyondPose);
  });
  summary[n] = { body, hl, hr, small, rej, face, uniqMed: q(uniq, 0.5), uniqMax: Math.max(...uniq), beyondMed: q(beyond, 0.5), beyondMax: Math.max(...beyond) };
  L(`| ${n} | ${body} | ${hl} / ${hr} (${pct(hl, body)} / ${pct(hr, body)}) | ${small} | ${rej} | ${pct(agree, attachedTotal)} | ${face} (${pct(face, body)}) | ${faceSmall} | ${f1(q(uniq, 0.5), 0)} / ${Math.max(0, ...uniq)} | ${f1(q(beyond, 0.5), 0)} / ${Math.max(0, ...beyond)} | ${f1(q(wristD, 0.5))} | ${f1(q(noseD, 0.5))} |`);
}
L();

// ---- 4. Stills -------------------------------------------------------------------------------------------------------
const st = load("stills-both");
if (st) {
  L("## Stills (full frame, no body crop)");
  L();
  ["hands.jpg", "portrait.jpg", "pose.jpg"].forEach((name, i) => {
    const f = st.frames[i]!;
    const h = f.regional.find((x) => x.kind === "mp-hand")?.hands ?? [];
    const fc = f.regional.find((x) => x.kind === "mp-face")?.face;
    const ang = fc ? X.headAngles(fc.matrix) : null;
    L(`- ${name}: ${h.length} hand(s) (${h.map((x) => `${x.handedness} ${x.score.toFixed(2)}`).join(", ") || "none"}); face ${fc ? `found${ang ? ` (matrix yaw ${ang.yaw.toFixed(1)}°, pitch ${ang.pitch.toFixed(1)}°, roll ${ang.roll.toFixed(1)}°)` : ""}` : "not found"}`);
  });
  L();
}

// ---- 5. Cost: latency, memory, primary degradation --------------------------------------------------------------------
L("## Cost (sandbox CPU, headless Chrome, not a phone)");
L();
L("| Run | Model load ms | Regional infer med / p95 ms | Primary infer med / p95 ms | Peak browser RSS MB | JS heap MB |");
L("|---|---|---|---|---|---|");
for (const n of ["stills-both", "asl-hand-full", "pose1-hand-full", "pose1-both-roi", "squats-both-roi", "pose1-primary-conc", "pose1-primary+both-conc"]) {
  const r = load(n); if (!r) continue;
  const inf = r.frames.flatMap((f) => f.regional.map((x) => x.inferMs)), pm = r.frames.map((f) => f.primaryMs ?? NaN);
  L(`| ${n} | ${Object.entries(r.loadMs).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(", ")} | ${f1(q(inf, 0.5))} / ${f1(q(inf, 0.95))} | ${f1(q(pm, 0.5))} / ${f1(q(pm, 0.95))} | ${f1(r.peakRssMB, 0)} | ${f1(r.heapMB ?? NaN, 0)} |`);
}
const a = load("pose1-primary-conc"), b = load("pose1-primary+both-conc");
if (a && b) {
  const pa = a.frames.map((f) => f.primaryMs ?? NaN), pb = b.frames.map((f) => f.primaryMs ?? NaN);
  L();
  L(`Primary-model degradation, worst case (regional models dispatched whenever idle, hands + face, 30 fps cadence): median ${f1(q(pa, 0.5))} -> ${f1(q(pb, 0.5))} ms (${f1((100 * (q(pb, 0.5) - q(pa, 0.5))) / q(pa, 0.5))}%), p95 ${f1(q(pa, 0.95))} -> ${f1(q(pb, 0.95))} ms (${f1((100 * (q(pb, 0.95) - q(pa, 0.95))) / q(pa, 0.95))}%). The live scheduler uses 200-300 ms intervals and backs off when the primary's frame gap rises; the live Lab measurement (end-to-end fps) is the criterion X4 reading.`);
  summary.degradation = { medA: q(pa, 0.5), medB: q(pb, 0.5), p95A: q(pa, 0.95), p95B: q(pb, 0.95) };
}
L();
writeFileSync(join(here, "..", "results", "2026-12-10-extended", "regional-models.md"), lines.join("\n"));
writeFileSync(join(here, "..", "out", "regional", "summary.json"), JSON.stringify(summary, null, 1));
console.log(lines.join("\n"));
