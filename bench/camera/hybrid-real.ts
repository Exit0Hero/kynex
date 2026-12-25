/**
 * DEVELOPMENT ONLY (25 Dec 2026, docs/camera-evidence/2026-12-25_hybrid-detector-criteria.md, HY-3).
 * Step 1 (`detect`): NanoDet-Plus person boxes for every frame (15 fps) of each recording, offline on the laptop
 *   processor (ONNX Runtime Web in Node). Output: <out>/<id>.det.json.gz (boxes only; no pictures kept).
 * Step 2 (`replay`): replays the app's hybrid gate (hybrid-gate.ts) on the cached single-person poses with the detector
 *   result for frame k usable at frame k + HY_D (default 3), and estimates phone model time with the 14 Dec constants
 *   (31 ms one-person, 54 ms two-person, +11 ms on the first one-person frame after a two-person one).
 *
 *   ORT_FROM=<dir with node_modules/onnxruntime-web> node bench/camera/hybrid-real.ts detect <list.tsv> <model.onnx> <out>
 *   node bench/camera/hybrid-real.ts replay <poses dir> <det dir> [exclude ids, comma-separated]
 * Nothing leaves the machine.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { DET_SIZE, decodeNanodet, preprocessNanodet } from "../../artifacts/web/src/lib/person-detector-core.ts";
import { HybridGate, type PersonBox } from "../../artifacts/web/src/lib/hybrid-gate.ts";
import { SubjectContinuity } from "../../artifacts/web/src/lib/subject-continuity.ts";
import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";

const [mode, a, b, c, d] = process.argv.slice(2);
const FPS = 15;

async function detect(list: string, model: string, out: string) {
  const req = createRequire(join(process.env.ORT_FROM ?? process.cwd(), "x.js"));
  const ort = req("onnxruntime-web");
  ort.env.wasm.numThreads = 1;
  const session = await ort.InferenceSession.create(model);
  mkdirSync(out, { recursive: true });
  const rows = readFileSync(list, "utf8").replace(/^\uFEFF/, "").split("\n").filter(Boolean).map((l) => l.trim().split("\t"));
  for (const [id, path] of rows) {
    const dst = join(out, `${id}.det.json.gz`);
    if (existsSync(dst)) continue;
    const t0 = Date.now(), frameBytes = DET_SIZE * DET_SIZE * 4, boxes: PersonBox[][] = [];
    let buf = Buffer.alloc(0);
    const queue: Buffer[] = [];
    const ff = spawn("ffmpeg", ["-loglevel", "error", "-i", path!, "-vf", `fps=${FPS},scale=${DET_SIZE}:${DET_SIZE}`, "-pix_fmt", "rgba", "-f", "rawvideo", "pipe:1"]);
    ff.stdout.on("data", (chunk: Buffer) => { buf = Buffer.concat([buf, chunk]); while (buf.length >= frameBytes) { queue.push(buf.subarray(0, frameBytes)); buf = buf.subarray(frameBytes); } });
    const done = new Promise<void>((ok) => ff.on("close", () => ok()));
    let closed = false; void done.then(() => { closed = true; });
    while (!closed || queue.length) {
      const f = queue.shift();
      if (!f) { await new Promise((r) => setTimeout(r, 5)); continue; }
      const res = await session.run({ [session.inputNames[0]]: new ort.Tensor("float32", preprocessNanodet(new Uint8Array(f.buffer, f.byteOffset, f.length)), [1, 3, DET_SIZE, DET_SIZE]) });
      boxes.push(decodeNanodet(res[session.outputNames[0]].data).map((x) => x.map((v) => Math.round(v * 1e4) / 1e4) as unknown as PersonBox));
    }
    writeFileSync(dst, gzipSync(JSON.stringify({ format: "kynex-hybrid-det/1", id, fps: FPS, detector: "nanodet-plus-m_320", boxes })));
    console.log(`${id}\t${boxes.length} frames\t${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
}

function replay(poses: string, dets: string, exclude: Set<string>) {
  const D = Number(process.env.HY_D ?? 3), DT = 1000 / FPS;
  const rows: { id: string; frames: number; oneShare: number; estMs: number; saving: number }[] = [];
  for (const f of readdirSync(dets).filter((x) => x.endsWith(".det.json.gz")).sort()) {
    const id = f.replace(".det.json.gz", "");
    if (exclude.has(id) || !existsSync(join(poses, `${id}.pf.json.gz`))) continue;
    const det = JSON.parse(gunzipSync(readFileSync(join(dets, f))).toString()).boxes as PersonBox[][];
    const pf = JSON.parse(gunzipSync(readFileSync(join(poses, `${id}.pf.json.gz`))).toString());
    const n = Math.min(det.length, pf.frames.length);
    const sc = new SubjectContinuity({ multiple: "continuity" }), gate = new HybridGate();
    let est = 0, one = 0, prevOne = false, last = null as ReturnType<SubjectContinuity["select"]>;
    for (let k = 0; k < n; k++) {
      const t = Math.round(k * DT), j = k - D;
      if (j >= 0) gate.detector({ t: Math.round(j * DT), boxes: det[j]! });
      const raw = pf.frames[k] as number[];
      const cand = raw && raw.length > 10 ? [unpackDiagFrame([t, ...raw.slice(1)])] : [];
      const isOne = gate.decide(t, { needsVerification: sc.needsVerification, patient: last }) === "one";
      // Cached poses are single-person: the same body stands in for both models' output (an approximation; see header).
      const sel = isOne ? sc.selectPrimaryOnly(cand) : sc.select(cand);
      if (!isOne) gate.ranTwo(t); else if (!sel) gate.refused(t);
      if (sel) last = sel;
      est += isOne ? (prevOne ? 31 : 42) : 54; if (isOne) one++; prevOne = isOne;
    }
    if (!n) continue;
    rows.push({ id, frames: n, oneShare: Math.round((100 * one) / n), estMs: Math.round((est / n) * 10) / 10, saving: Math.round((1000 * (54 - est / n)) / 54) / 10 });
  }
  rows.sort((x, y) => x.saving - y.saving);
  for (const r of rows) console.log(`${r.id.padEnd(28)} ${String(r.frames).padStart(5)} one ${String(r.oneShare).padStart(3)} %  est ${r.estMs} ms  saving ${r.saving} %`);
  const q = (p: number) => rows[Math.min(rows.length - 1, Math.floor(p * rows.length))]!;
  const med = rows.length % 2 ? rows[rows.length >> 1]!.saving : (rows[rows.length / 2 - 1]!.saving + rows[rows.length / 2]!.saving) / 2;
  console.log(`clips ${rows.length}  median saving ${med.toFixed(1)} %  p25 ${q(0.25).saving} %  p75 ${q(0.75).saving} %  (D = ${D})`);
}

if (mode === "detect") await detect(a!, b!, c!);
else if (mode === "replay") replay(a!, b!, new Set((c ?? "").split(",").filter(Boolean)));
else throw new Error("usage: hybrid-real.ts detect <list> <model> <out> | replay <poses> <dets> [exclude]");
void d;
