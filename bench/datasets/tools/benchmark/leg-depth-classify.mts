// Regional depth reliability, Stage 1: classify every leg world bone-length discontinuity in squat/lunge sequences.
// A discontinuity = world thigh or shank length outside 0.70-1.43x the same bone's last available length (<= 250 ms).
// Classes (first match wins, in this order): flip (torso up-vector reversal at this frame or the previous one),
// swap (image left/right cross-assignment of knees or ankles), occlusion (a bone joint below image visibility 0.65 now
// or in the reference frame), rapid (a bone joint moved > 0.25 torso lengths in the image), depth (image-plane bone is
// continuous: image length ratio within 0.8-1.25, and the world change is mostly along z), other.
// Stage "model" = selected pose before our layers; "smoothed" = after PoseIntegrity + PoseSmoother.
// usage: tsx leg-depth-classify.mts <multiviewDir> <phoneDir> <out.json>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
const REPO = process.env.KYNEX_REPO ?? "D:/dev/kynex-wt/reacq", E = `${REPO}/lib/motion-experimental/src`;
const { SubjectContinuity } = await import(`file:///${REPO}/artifacts/web/src/lib/subject-continuity.ts`);
const { PoseIntegrity } = await import(`file:///${REPO}/artifacts/web/src/lib/pose-integrity.ts`);
const { unpackDiagFrame } = await import(`file:///${E}/replay.ts`);
const { PoseSmoother } = await import(`file:///${E}/filters.ts`);
type P = { x: number; y: number; z: number; visibility: number };
type F = { t: number; aspect: number; image: P[]; world: P[] };
const [MV, PH, OUT] = process.argv.slice(2) as [string, string, string];
const PHONE: Record<number, string> = { 1: "squat", 3: "forward-lunge" };
const LEG: Record<string, [number, number]> = { thighL: [23, 25], thighR: [24, 26], shankL: [25, 27], shankR: [26, 28] };
const fin = (p: P) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
const d2 = (a: P, b: P, s: number) => Math.hypot((a.x - b.x) * s, a.y - b.y);
const d3 = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const up = (w: P[]) => [(w[11]!.x + w[12]!.x - w[23]!.x - w[24]!.x) / 2, (w[11]!.y + w[12]!.y - w[23]!.y - w[24]!.y) / 2, (w[11]!.z + w[12]!.z - w[23]!.z - w[24]!.z) / 2];
const torso = (f: F) => Math.hypot(((f.image[11]!.x + f.image[12]!.x - f.image[23]!.x - f.image[24]!.x) / 2) * f.aspect, (f.image[11]!.y + f.image[12]!.y - f.image[23]!.y - f.image[24]!.y) / 2);

function classify(frames: F[], fps: number) {
  const counts: Record<string, number> = {}; let prev: F | null = null, prevFlip = false;
  const last: Record<string, { t: number; f: F }> = {};
  let n = 0;
  for (const f of frames) {
    n++;
    let flip = false;
    if (prev && f.t - prev.t < 250 && fin(f.world[11]!) && fin(prev.world[11]!)) { const a = up(f.world), b = up(prev.world); flip = a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]! < 0; }
    const T = torso(f);
    for (const [b, [i, j]] of Object.entries(LEG)) {
      if (!fin(f.world[i]!) || !fin(f.world[j]!) || f.image[i]!.visibility < 0.5 || f.image[j]!.visibility < 0.5) continue;
      const L = last[b];
      if (L && f.t - L.t < 250) {
        const g = L.f, r = d3(f.world[i]!, f.world[j]!) / Math.max(1e-6, d3(g.world[i]!, g.world[j]!));
        if (r > 1.43 || r < 0.7) {
          let cls = "other";
          const side = b.endsWith("L") ? 0 : 1, [kl, kr, al, ar] = [25, 26, 27, 28];
          const cross = (l: number, rr: number) => d2(f.image[l]!, g.image[rr]!, f.aspect) + d2(f.image[rr]!, g.image[l]!, f.aspect) < 0.5 * (d2(f.image[l]!, g.image[l]!, f.aspect) + d2(f.image[rr]!, g.image[rr]!, f.aspect));
          const ir = d2(f.image[i]!, f.image[j]!, f.aspect) / Math.max(1e-6, d2(g.image[i]!, g.image[j]!, g.aspect));
          const dz = Math.abs((f.world[j]!.z - f.world[i]!.z) - (g.world[j]!.z - g.world[i]!.z));
          const dxy = Math.hypot((f.world[j]!.x - f.world[i]!.x) - (g.world[j]!.x - g.world[i]!.x), (f.world[j]!.y - f.world[i]!.y) - (g.world[j]!.y - g.world[i]!.y));
          const moved = Math.max(d2(f.image[i]!, g.image[i]!, f.aspect), d2(f.image[j]!, g.image[j]!, f.aspect)) / Math.max(1e-3, T);
          void side;
          if (flip || prevFlip) cls = "flip";
          else if (cross(kl, kr) || cross(al, ar)) cls = "swap";
          else if ([i, j].some((k) => f.image[k]!.visibility < 0.65 || g.image[k]!.visibility < 0.65)) cls = "occlusion";
          else if (moved > 0.25) cls = "rapid";
          else if (ir >= 0.8 && ir <= 1.25 && dz > dxy) cls = "depth";
          counts[cls] = (counts[cls] ?? 0) + 1;
          counts[`${cls}:${b.slice(0, -1)}`] = (counts[`${cls}:${b.slice(0, -1)}`] ?? 0) + 1;
        }
      }
      last[b] = { t: f.t, f };
    }
    prevFlip = flip; prev = f;
  }
  const min = n / fps / 60;
  return Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Math.round((v / min) * 10) / 10]));
}

function stages(cands: F[][]) {
  const sc = new SubjectContinuity({ multiple: "continuity" }), integ = new PoseIntegrity(), sm = new PoseSmoother();
  const model: F[] = [], smoothed: F[] = [];
  for (const c of cands) { const s = sc.select(c) as F | null; if (!s) continue; model.push(s); const g = integ.apply(s); if (g) smoothed.push(sm.apply(g) as F); }
  return { model, smoothed };
}
const res: unknown[] = [];
for (const file of readdirSync(MV).filter((f) => /squat.*\.mpf\.json\.gz$/.test(f)).sort()) {
  const d = JSON.parse(gunzipSync(readFileSync(`${MV}/${file}`)).toString()) as { fps: number; frames: number[][][] };
  const { model, smoothed } = stages(d.frames.map((ps) => ps.map((p) => unpackDiagFrame(p) as F)));
  const v = /_(front|side|diagonal)\./.exec(file)![1];
  res.push({ id: file.replace(".mpf.json.gz", ""), group: `squat/${v}`, minutes: model.length / d.fps / 60, model: classify(model, d.fps), smoothed: classify(smoothed, d.fps) });
}
for (const file of readdirSync(PH).filter((f) => /run[13]\.json$/.test(f))) {
  const n = +/run(\d+)/.exec(file)![1]!, run = JSON.parse(readFileSync(`${PH}/${file}`, "utf8")).run as { frames: { pf?: number[] }[] };
  const fr = run.frames.filter((x) => x.pf).map((x) => [unpackDiagFrame(x.pf!) as F]);
  const fps = fr.length / ((fr.at(-1)![0]!.t - fr[0]![0]!.t) / 1000);
  const { model, smoothed } = stages(fr);
  res.push({ id: `phone-retest-run${n}`, group: `phone/${PHONE[n]}`, minutes: model.length / fps / 60, model: classify(model, fps), smoothed: classify(smoothed, fps) });
}
writeFileSync(OUT, JSON.stringify({ format: "kynex-leg-depth-classes/1", note: "per minute of tracked time; engineering classes, no ground truth", results: res }, null, 1));
const g: Record<string, { m: number; model: Record<string, number>; smoothed: Record<string, number> }> = {};
for (const r of res as { group: string; minutes: number; model: Record<string, number>; smoothed: Record<string, number> }[]) {
  const a = (g[r.group] ??= { m: 0, model: {}, smoothed: {} }); a.m += r.minutes;
  for (const st of ["model", "smoothed"] as const) for (const [k, v] of Object.entries(r[st])) if (!k.includes(":")) a[st][k] = (a[st][k] ?? 0) + v * r.minutes;
}
for (const [k, a] of Object.entries(g)) for (const st of ["model", "smoothed"] as const)
  console.log(`${k} ${st}: ` + ["flip", "swap", "occlusion", "rapid", "depth", "other"].map((c) => `${c} ${((a[st][c] ?? 0) / a.m).toFixed(1)}`).join(" | ") + "  (per min)");
