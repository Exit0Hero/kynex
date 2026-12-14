/**
 * DEVELOPMENT-ONLY Phase 6 regional-model benchmark (served by the Vite dev server; not in the production build).
 * Runs the REAL regional worker (src/lib/regional/regional.worker.ts) and, optionally, the primary MediaPipe pose model
 * on identical frames from public/zz-devdata/<set>/, and leaves results in window.__bench for bench/regional/run.mjs.
 *   ?set=asl|asl-occl|...|pose1|squats|stills  &n=65  &kind=none|hand|face|both  &roi=pose|none  &primary=1|0
 *   &concurrent=1  : regional requests are NOT awaited (like the live app) so primary-model slowdown can be measured
 */
import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { extended } from "@kynex/motion-experimental";
import type { FromRegional, ToRegional } from "../src/lib/regional/regional.worker.ts";

const q = new URLSearchParams(location.search);
const set = q.get("set") ?? "asl";
const n = Number(q.get("n") ?? 65);
const kind = q.get("kind") ?? "hand";
const useRoi = q.get("roi") === "pose";
const primary = q.get("primary") !== "0";
const concurrent = q.get("concurrent") === "1";
/** Phase 7: track=1 uses the worker's VIDEO-mode hand instance (full frame); resize=<px> scales the long side down. */
const track = q.get("track") === "1";
const resize = Number(q.get("resize") ?? 0);
const fps = Number(q.get("fps") ?? (set === "squats" ? 5 : set.startsWith("asl") ? 5 : 30));
const STILLS = ["hands.jpg", "portrait.jpg", "pose.jpg"];
const log = (s: string) => { document.getElementById("log")!.textContent += `\n${s}`; };
type Px = [number, number, number];
interface FrameOut { primaryMs: number | null; pose: Px[] | null; regional: { kind: string; inferMs: number; rois: (extended.Roi | null)[]; hands?: { image: Px[]; world: Px[] | null; handedness: string; score: number }[]; face?: { image: Px[]; matrix: number[] | null } | null }[]; skipped?: string[] }
const w = window as unknown as { __bench?: unknown };

async function frame(i: number): Promise<ImageBitmap> {
  const img = new Image();
  img.src = set === "stills" ? `/zz-devdata/stills/${STILLS[i]}` : `/zz-devdata/${set}/f${String(i + 1).padStart(3, "0")}.png`;
  await img.decode();
  return createImageBitmap(img);
}
const worker = new Worker("/regional/regional.worker.js"); // the same pre-bundled worker the app uses
let nextId = 1;
const waiters = new Map<number | string, (m: FromRegional) => void>();
worker.onmessage = (e: MessageEvent<FromRegional>) => { const m = e.data; const key = "id" in m ? m.id : m.kind; waiters.get(key)?.(m); waiters.delete(key); };
const call = (m: ToRegional, key: number | string, transfer: Transferable[] = []) => new Promise<FromRegional>((res) => { waiters.set(key, res); worker.postMessage(m, transfer); });

async function main() {
  const out = { set, kind, roi: useRoi, primary, concurrent, loadMs: {} as Record<string, number>, frames: [] as FrameOut[], heapMB: null as number | null, error: undefined as string | undefined, size: [0, 0] };
  try {
    let pose: PoseLandmarker | null = null;
    if (primary || useRoi) {
      const t0 = performance.now();
      const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      pose = await PoseLandmarker.createFromOptions(fileset, { baseOptions: { modelAssetPath: "/models/pose_landmarker_full.task", delegate: "CPU" }, runningMode: "VIDEO", numPoses: 1 });
      out.loadMs.pose = performance.now() - t0;
    }
    const kinds = kind === "both" ? (["mp-hand", "mp-face"] as const) : kind === "hand" ? (["mp-hand"] as const) : kind === "face" ? (["mp-face"] as const) : ([] as const);
    for (const k of kinds) {
      const r = await call({ type: "load", kind: k, base: location.origin, delegate: (q.get("delegate") ?? "CPU") as "CPU" | "GPU" }, k);
      if (r.type !== "loaded") throw new Error(`${k}: ${"message" in r ? r.message : r.type}`);
      out.loadMs[k] = r.ms;
    }
    const busy: Record<string, boolean> = {};
    for (let i = 0; i < n; i++) {
      const bmp = await frame(i);
      const W = bmp.width, H = bmp.height;
      out.size = [W, H];
      const fo: FrameOut = { primaryMs: null, pose: null, regional: [] };
      let pf: { image: extended.Pt[]; world: extended.Pt[]; t: number; aspect: number } | null = null;
      if (pose) {
        const s = performance.now();
        const r = set === "stills" ? null : pose.detectForVideo(bmp, Math.round(i * (1000 / fps)) + 1);
        fo.primaryMs = set === "stills" ? null : performance.now() - s;
        const lm = r?.landmarks[0];
        if (lm) { pf = { image: lm.map((p) => ({ x: p.x, y: p.y, z: p.z, visibility: p.visibility })), world: (r!.worldLandmarks[0] ?? lm).map((p) => ({ x: p.x, y: p.y, z: p.z })), t: i, aspect: W / H }; fo.pose = lm.map((p) => [p.x * W, p.y * H, p.visibility ?? 0]); }
      }
      const jobs: Promise<void>[] = [];
      for (const k of kinds) {
        if (concurrent && busy[k]) { (fo.skipped ??= []).push(k); continue; }
        const rois = useRoi && pf
          ? (k === "mp-hand" ? (["left", "right"] as const).map((s) => extended.handRoi(pf as never, s, W, H)).filter((x): x is extended.Roi => !!x) : [extended.faceRoi(pf as never, W, H)])
          : [null];
        const use = rois.length ? rois : [null];
        const sc = !use[0] && resize && Math.max(W, H) > resize ? resize / Math.max(W, H) : 1;
        const images = await Promise.all(use.map((r) => (r || sc === 1 ? createImageBitmap(bmp, r?.x ?? 0, r?.y ?? 0, r?.width ?? W, r?.height ?? H) : createImageBitmap(bmp, { resizeWidth: Math.round(W * sc), resizeHeight: Math.round(H * sc) }))));
        const id = nextId++;
        busy[k] = true;
        const job = call({ type: "infer", id, kind: k, images, numHands: use[0] ? 1 : Number(q.get("nh") ?? 2), ...(track && k === "mp-hand" && !use[0] ? { track: true, ts: Math.round(i * (1000 / fps)) + 1 } : {}) }, id, images).then((m) => {
          busy[k] = false;
          if (m.type !== "result") { fo.regional.push({ kind: k, inferMs: NaN, rois: use }); return; }
          const px = (a: Float32Array, roi: extended.Roi | null): Px[] => { const o: Px[] = []; for (let j = 0; j < a.length; j += 3) { const p = roi ? extended.cropToFrame({ x: a[j]!, y: a[j + 1]!, z: a[j + 2]! }, roi, W, H) : { x: a[j]!, y: a[j + 1]!, z: a[j + 2]! }; o.push([p.x * W, p.y * H, p.z ?? 0]); } return o; };
          const rec: FrameOut["regional"][number] = { kind: k, inferMs: m.inferMs, rois: use };
          if (k === "mp-hand") rec.hands = m.perImage.flatMap((r, j) => (r.hands ?? []).map((h) => ({ image: px(h.image, use[j] ?? null), world: h.world ? px(h.world, null) : null, handedness: h.handedness, score: h.score })));
          else { const f = m.perImage[0]?.face; rec.face = f ? { image: px(f.image, use[0] ?? null), matrix: f.matrix } : null; }
          fo.regional.push(rec);
        });
        jobs.push(job);
      }
      if (!concurrent) await Promise.all(jobs);
      out.frames.push(fo);
      bmp.close();
      if (concurrent) await new Promise((r) => setTimeout(r, 1000 / 30)); // camera cadence
    }
    await new Promise((r) => setTimeout(r, 500));
  } catch (e) { out.error = e instanceof Error ? e.message : String(e); }
  const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  if (mem) out.heapMB = mem.usedJSHeapSize / 1048576;
  worker.terminate();
  w.__bench = out;
  log(`done ${set} ${kind}: ${out.frames.length} frames ${out.error ?? ""}`);
}
void main();
