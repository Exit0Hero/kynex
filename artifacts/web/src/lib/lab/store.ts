/**
 * Movement Lab recordings are kept ON THIS DEVICE ONLY (IndexedDB "kynex-lab"), like exercise videos (videos.ts):
 * never uploaded. Each recording: the camera video (if the browser can record) + the synchronised analysed frames.
 *
 * Phase 7 (P7.12): new recordings store their frames as ONE gzip-compressed JSON Blob (lossless; meta.storage =
 * "gzip-json"), so saving does not structured-clone thousands of nested arrays and listing does not load every
 * recording's frames into memory. Older recordings (Phase 5 v1, Phase 6 v2) keep their plain `frames` array and load
 * unchanged. Storage failures are reported (quota vs other) instead of being swallowed.
 */
import type { LabFrame, LabMeta } from "./session.ts";

const DB = "kynex-lab";
const STORE = "recordings";

export interface LabRecording { meta: LabMeta; frames: LabFrame[]; video: Blob | null; videoStartOffsetMs: number }
export interface LabListing { id: string; createdAt: string; durationMs: number; exercise: string | null; frames: number; hasVideo: boolean }
/** What IndexedDB holds: frames either plain (older recordings) or compressed. */
interface Stored { meta: LabMeta & { frameCount?: number; storage?: "gzip-json" }; frames: LabFrame[]; framesGz?: Blob; video: Blob | null; videoStartOffsetMs: number }
export interface SaveResult { ok: boolean; reason?: "quota" | "error"; message?: string; bytes?: number; ms?: number }

/** Lossless frame codec (exported for tests): JSON -> gzip Blob, and back. Plain JSON Blob where gzip is unavailable. */
export async function encodeFrames(frames: readonly LabFrame[]): Promise<{ blob: Blob; storage: "gzip-json" | "json" }> {
  const json = new Blob([JSON.stringify(frames)], { type: "application/json" });
  if (typeof CompressionStream === "undefined") return { blob: json, storage: "json" };
  return { blob: await new Response(json.stream().pipeThrough(new CompressionStream("gzip"))).blob(), storage: "gzip-json" };
}
export async function decodeFrames(blob: Blob, storage: "gzip-json" | "json" = "gzip-json"): Promise<LabFrame[]> {
  const stream = storage === "gzip-json" ? blob.stream().pipeThrough(new DecompressionStream("gzip")) : blob.stream();
  return JSON.parse(await new Response(stream).text()) as LabFrame[];
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "meta.id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const r = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(r.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  }));
}
const isQuota = (e: unknown) => e instanceof DOMException && (e.name === "QuotaExceededError" || e.code === 22);
export async function saveRecording(r: LabRecording): Promise<SaveResult> {
  const t0 = performance.now();
  try {
    const { blob, storage } = await encodeFrames(r.frames);
    const stored: Stored = { meta: { ...r.meta, frameCount: r.frames.length, ...(storage === "gzip-json" ? { storage } : {}) }, frames: [], framesGz: blob, video: r.video, videoStartOffsetMs: r.videoStartOffsetMs };
    if (storage === "json") { stored.frames = [...r.frames]; delete stored.framesGz; }
    await tx("readwrite", (s) => s.put(stored));
    void navigator.storage?.persist?.();
    return { ok: true, bytes: blob.size + (r.video?.size ?? 0), ms: performance.now() - t0 };
  } catch (e) {
    return isQuota(e) ? { ok: false, reason: "quota", message: "This device's browser storage is full. Delete old recordings, or download this one instead." } : { ok: false, reason: "error", message: e instanceof Error ? e.message : String(e) };
  }
}
export async function getRecording(id: string): Promise<LabRecording | null> {
  try {
    const s = (await tx("readonly", (st) => st.get(id))) as Stored | undefined;
    if (!s) return null;
    const frames = s.framesGz ? await decodeFrames(s.framesGz, s.meta.storage ?? "json") : s.frames;
    const { frameCount: _c, storage: _s, ...meta } = s.meta;
    return { meta: meta as LabMeta, frames, video: s.video, videoStartOffsetMs: s.videoStartOffsetMs };
  } catch { return null; }
}
export async function listRecordings(): Promise<LabListing[]> {
  try {
    const all = (await tx("readonly", (s) => s.getAll())) as Stored[];
    return all.map((r) => ({ id: r.meta.id, createdAt: r.meta.createdAt, durationMs: r.meta.durationMs, exercise: r.meta.exercise, frames: r.meta.frameCount ?? r.frames.length, hasVideo: !!r.video }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch { return []; }
}
export async function deleteRecording(id: string): Promise<void> { try { await tx("readwrite", (s) => s.delete(id)); } catch { /* gone */ } }
/** Free browser storage (MB), or null when the browser does not say. */
export async function freeStorageMB(): Promise<number | null> {
  try { const e = await navigator.storage?.estimate?.(); return e && e.quota !== undefined && e.usage !== undefined ? (e.quota - e.usage) / 1048576 : null; } catch { return null; }
}
