// The only way bench tools hand video pictures to a browser page. Added 1 Jan 2027 after the batch extractor was found
// serving every video's pictures under the same addresses (/frame/f00001.jpg ...), so Chrome could reuse a picture of an
// earlier video from its memory cache (bench/results/2027-01-01-extraction-integrity).
// Two independent protections: an address that no other video can have, and a SHA-256 of the bytes the page really got.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const sha256 = (b: Uint8Array | string) => createHash("sha256").update(b).digest("hex");

export class FrameSource {
  private n = 0;
  private now: { key: string; dir: string; videoSha256: string; seen: Map<string, string>; aspect: number | null } | null = null;
  /** Starts a video. Addresses of every earlier video stop being served. */
  open(dir: string, videoSha256: string) {
    if (!/^[0-9a-f]{64}$/.test(videoSha256)) throw new Error("FrameSource.open needs the video's SHA-256");
    this.now = { key: `${++this.n}-${videoSha256.slice(0, 16)}`, dir, videoSha256, seen: new Map(), aspect: null };
  }
  url(name: string) { return `/frame/${this.cur().key}/${name}`; }
  /** Bytes for a request, or null when the address belongs to another video. */
  serve(pathname: string): Buffer | null {
    const m = /^\/frame\/([^/]+)\/([^/\\]+)$/.exec(pathname), c = this.now;
    if (!m || !c || m[1] !== c.key) return null;
    const f = join(c.dir, m[2]!);
    return existsSync(f) ? readFileSync(f) : null;
  }
  /** Call with what the page reports for a picture BEFORE its reading is kept. Throws on any doubt. */
  check(name: string, pageSha256: string, width: number, height: number) {
    const c = this.cur(), want = sha256(readFileSync(join(c.dir, name)));
    if (pageSha256 !== want) throw new Error(`WRONG PICTURE: ${name} of video ${c.key}: the page had ${pageSha256.slice(0, 12)}, the video has ${want.slice(0, 12)}`);
    if (c.seen.has(name)) throw new Error(`picture ${name} read twice`);
    const a = width / height;
    if (c.aspect !== null && Math.abs(a - c.aspect) > 1e-6) throw new Error(`picture shape changed inside one video at ${name}`);
    c.aspect = a; c.seen.set(name, want);
  }
  /** Proof stored with the readings: the video's hash and one hash over all its picture hashes, in order. */
  proof(expected: string[]) {
    const c = this.cur();
    if (expected.length !== c.seen.size || expected.some((n) => !c.seen.has(n))) throw new Error(`${c.seen.size} of ${expected.length} pictures were checked`);
    return { videoSha256: c.videoSha256, pictures: expected.length, picturesSha256: picturesSha256(expected.map((n) => c.seen.get(n)!)) };
  }
  private cur() { if (!this.now) throw new Error("FrameSource: no video is open"); return this.now; }
}

export const picturesSha256 = (hashes: string[]) => sha256(hashes.join("\n"));

/** Runs in the page (needs https for crypto.subtle): decodes exactly the bytes it hashed. */
export const LOAD_IN_PAGE = `window.__loadFrame = async (url) => {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error("picture not served: " + url);
  const bytes = await r.arrayBuffer();
  const sha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const at = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" })), img = new Image();
  try { img.src = at; await img.decode(); } finally { URL.revokeObjectURL(at); }
  return { img, sha };
};`;
