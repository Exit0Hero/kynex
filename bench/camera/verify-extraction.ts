// Do saved readings belong to the videos they are named after? For every file: the video's SHA-256, then the pictures cut
// again with the same settings and hashed, against the proof stored by extract-batch.mjs. Files made before 1 Jan 2027
// carry no proof and are reported as UNPROVEN. Also finds identical readings shared by two videos.
//   node bench/camera/verify-extraction.ts <list.tsv: id, video path> <poses dir> [older poses dir to compare]
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { picturesSha256, sha256 } from "./frame-source.ts";
type Saved = { frames: number[][]; meta: { fps: number; height: number | null; videoSha256?: string; picturesSha256?: string } };

/** Videos sharing more than `min` exactly equal readings (the time is ignored), and videos whose picture shape changes. */
export function mixedUp(files: Map<string, number[][]>, min = 2) {
  const seen = new Map<string, string>(), out: string[] = [];
  for (const [id, frames] of files) {
    const per = new Map<string, number>();
    for (const f of frames) if (f.length > 1) { const h = sha256(JSON.stringify(f.slice(1))), o = seen.get(h); if (o && o !== id) per.set(o, (per.get(o) ?? 0) + 1); else seen.set(h, id); }
    for (const [o, k] of per) if (k > min) out.push(`${id} = ${o} x${k}`);
    if (new Set(frames.filter((f) => f.length > 1).map((f) => f[1])).size > 1) out.push(`${id} changes picture shape`);
  }
  return out;
}
/** Share of pictures where a shoulder, hip, knee or ankle moved by more than `by` of the picture, or a person appeared or vanished. */
export function changed(a: number[][], b: number[][], by = 0.05) {
  const at: number[] = [], pts = [11, 12, 23, 24, 25, 26, 27, 28];
  for (let i = 0; i < Math.max(a.length, b.length); i++) { const p = a[i], q = b[i]; if (!p || !q || p.length !== q.length || (p.length > 1 && pts.some((k) => Math.abs(p[2 + k * 5]! - q[2 + k * 5]!) > by || Math.abs(p[3 + k * 5]! - q[3 + k * 5]!) > by))) at.push(i); }
  return at;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [list, dir, older] = process.argv.slice(2), bad: string[] = [], unproven: string[] = [], all = new Map<string, number[][]>(), moved: string[] = [];
  const load = (d: string, id: string) => JSON.parse(gunzipSync(readFileSync(join(d, `${id}.pf.json.gz`))).toString()) as Saved;
  let proven = 0;
  for (const [id, video] of readFileSync(list!, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean).map((l) => l.split("\t") as [string, string])) {
    if (!existsSync(join(dir!, `${id}.pf.json.gz`))) { bad.push(`${id}: no readings`); continue; }
    const s = load(dir!, id); all.set(id, s.frames);
    if (older && existsSync(join(older, `${id}.pf.json.gz`))) { const o = load(older, id), at = changed(o.frames, s.frames); moved.push([id, s.frames.length, at.length, at.length ? (at[0]! / s.meta.fps).toFixed(1) : "", at.length ? (at.at(-1)! / s.meta.fps).toFixed(1) : ""].join("\t")); }
    if (!s.meta.videoSha256) { unproven.push(id); continue; }
    if (sha256(readFileSync(video)) !== s.meta.videoSha256) { bad.push(`${id}: another video`); continue; }
    const tmp = mkdtempSync(join(tmpdir(), "kx-verify-"));
    try {
      execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", video, "-vf", s.meta.height ? `fps=${s.meta.fps},scale=-2:${s.meta.height}` : `fps=${s.meta.fps}`, "-q:v", "3", join(tmp, "f%05d.jpg")]);
      const h = readdirSync(tmp).sort().map((f) => sha256(readFileSync(join(tmp, f))));
      if (h.length !== s.frames.length || picturesSha256(h) !== s.meta.picturesSha256) bad.push(`${id}: pictures differ`); else proven++;
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  }
  bad.push(...mixedUp(all));
  console.log(`${proven} proven, ${unproven.length} unproven, problems: ${bad.length ? bad.join("; ") : "none"}`);
  if (moved.length) console.log("id\tpictures\tchanged\tfirst_s\tlast_s\n" + moved.join("\n"));
  process.exitCode = bad.length ? 1 : 0;
}
