/**
 * P0 (19 Dec 2026): explain why a model file did not load, instead of "Failed to parse model JSON".
 *
 * Field failure: MoveNet's files were not installed and the development server answered
 * /models/secondary/movenet-lightning.json with index.html (200, text/html). TF.js then reported a JSON parse error.
 * These helpers run only after a load has failed (no extra request on a normal start) and return one message naming
 * the file, what the server actually sent and the command that installs it. Pure checks are exported for tests and
 * for scripts/check-model-assets.mjs, which applies the same rules to the built files.
 */
export type AssetKind = "tfjs-graph" | "task" | "wasm" | "binary";

/** The command that installs each family of files (all opt-in except the primary pose model). */
export function installHint(url: string): string {
  if (/\/models\/secondary\//.test(url)) return "pnpm --filter @kynex/web secondary-assets";
  if (/\/models\/regional\//.test(url)) return "pnpm --filter @kynex/web secondary-assets --regional";
  if (/\/tfjs\//.test(url)) return "pnpm --filter @kynex/web secondary-assets";
  if (/pose_landmarker_full\.task$|\/mediapipe\//.test(url)) return "pnpm --filter @kynex/web pose-assets";
  return "the matching assets script in artifacts/web/scripts";
}

const looksLikeHtml = (contentType: string | null, head: string) =>
  (contentType ?? "").toLowerCase().includes("text/html") || /^\s*<(!doctype|html|head|body)/i.test(head);

/** Magic bytes: WebAssembly "\0asm"; MediaPipe .task = ZIP ("PK\x03\x04") at offset 0 or after a 2-byte prefix. */
export function hasMagic(kind: AssetKind, bytes: Uint8Array): boolean {
  const at = (o: number, sig: number[]) => sig.every((b, i) => bytes[o + i] === b);
  if (kind === "wasm") return at(0, [0x00, 0x61, 0x73, 0x6d]);
  if (kind === "task") return at(0, [0x50, 0x4b, 0x03, 0x04]) || at(2, [0x50, 0x4b, 0x03, 0x04]);
  return true;
}

export type AssetVerdict = { ok: true; weights?: string[] } | { ok: false; reason: string };

/**
 * Judge one HTTP response for a model file. `head` is the start of the body as text (for HTML / JSON),
 * `bytes` its first bytes (for magic numbers).
 */
export function judgeResponse(url: string, kind: AssetKind, status: number, contentType: string | null, head: string, bytes: Uint8Array): AssetVerdict {
  const install = `Install it with: ${installHint(url)}`;
  if (status === 404) return { ok: false, reason: `${url} is not on the server (HTTP 404). ${install}` };
  if (status < 200 || status >= 300) return { ok: false, reason: `${url} could not be fetched (HTTP ${status}).` };
  if (looksLikeHtml(contentType, head)) {
    return { ok: false, reason: `${url} returned a web page (${contentType ?? "no content type"}) instead of the model file: the file is not installed on this server. ${install}` };
  }
  if (kind === "tfjs-graph") {
    let json: { modelTopology?: unknown; weightsManifest?: { paths?: unknown }[] };
    try { json = JSON.parse(head); } catch { return { ok: false, reason: `${url} is not valid JSON (damaged or incomplete download). ${install}` }; }
    if (!json || typeof json !== "object" || !json.modelTopology || !Array.isArray(json.weightsManifest))
      return { ok: false, reason: `${url} is JSON but not a TensorFlow.js graph model (no modelTopology / weightsManifest).` };
    const weights = json.weightsManifest.flatMap((g) => (Array.isArray(g.paths) ? g.paths.filter((p): p is string => typeof p === "string") : []));
    return { ok: true, weights };
  }
  if ((kind === "task" || kind === "wasm") && !hasMagic(kind, bytes))
    return { ok: false, reason: `${url} is not a valid ${kind === "wasm" ? "WebAssembly" : "MediaPipe .task"} file (wrong signature; damaged download?). ${install}` };
  return { ok: true };
}

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;
const decoder = new TextDecoder();

async function inspect(url: string, kind: AssetKind, f: Fetch): Promise<AssetVerdict> {
  let res: Response;
  try { res = await f(url, kind === "tfjs-graph" ? { cache: "no-store" } : { cache: "no-store", headers: { Range: "bytes=0-63" } }); }
  catch (e) { return { ok: false, reason: `${url} could not be reached (${e instanceof Error ? e.message : String(e)}). Check the connection.` }; }
  const buf = new Uint8Array(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
  const status = res.status === 206 ? 200 : res.status;
  return judgeResponse(url, kind, status, res.headers.get("content-type"), decoder.decode(kind === "tfjs-graph" ? buf : buf.subarray(0, 64)), buf.subarray(0, 64));
}

/**
 * Check a model file and, for a TF.js graph model, every weight shard it lists. Returns null when everything looks
 * right (the original error then stands on its own), otherwise the reason.
 */
export async function diagnoseModelAsset(url: string, kind: AssetKind, f: Fetch = (u, i) => fetch(u, i)): Promise<string | null> {
  const v = await inspect(url, kind, f);
  if (!v.ok) return v.reason;
  for (const w of v.weights ?? []) {
    const abs = new URL(w, new URL(url, "http://x/"));
    const shard = /^[a-z]+:/i.test(url) ? abs.href : abs.pathname;
    const s = await inspect(shard, "binary", f);
    if (!s.ok) return s.reason.replace(shard, `${shard} (weights of ${url})`);
  }
  return null;
}

/**
 * Run `load`; if it fails, check `assets` in order (a single [url, kind] or several, e.g. worker script then model)
 * and replace the error with the first diagnosis found. A successful load makes no extra request.
 */
export async function loadWithDiagnosis<T>(assets: string | [string, AssetKind][], kind: AssetKind | (() => Promise<T>), load?: (() => Promise<T>) | Fetch, f?: Fetch): Promise<T> {
  const list: [string, AssetKind][] = typeof assets === "string" ? [[assets, kind as AssetKind]] : assets;
  const run = (typeof assets === "string" ? load : kind) as () => Promise<T>;
  const fetcher = (typeof assets === "string" ? f : load) as Fetch | undefined;
  try {
    return await run();
  } catch (e) {
    for (const [url, k] of list) {
      const why = await diagnoseModelAsset(url, k, fetcher).catch(() => null);
      if (why) throw new Error(why, { cause: e });
    }
    throw e;
  }
}
