/**
 * Movement Lab recordings are kept ON THIS DEVICE ONLY (IndexedDB "kynex-lab"), like exercise videos (videos.ts):
 * never uploaded. Each recording: the camera video (if the browser can record) + the synchronised analysed frames.
 */
import type { LabFrame, LabMeta } from "./session.ts";

const DB = "kynex-lab";
const STORE = "recordings";

export interface LabRecording { meta: LabMeta; frames: LabFrame[]; video: Blob | null; videoStartOffsetMs: number }
export interface LabListing { id: string; createdAt: string; durationMs: number; exercise: string | null; frames: number; hasVideo: boolean }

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
export async function saveRecording(r: LabRecording): Promise<boolean> {
  try { await tx("readwrite", (s) => s.put(r)); void navigator.storage?.persist?.(); return true; } catch { return false; }
}
export async function getRecording(id: string): Promise<LabRecording | null> {
  try { return ((await tx("readonly", (s) => s.get(id))) as LabRecording | undefined) ?? null; } catch { return null; }
}
export async function listRecordings(): Promise<LabListing[]> {
  try {
    const all = (await tx("readonly", (s) => s.getAll())) as LabRecording[];
    return all.map((r) => ({ id: r.meta.id, createdAt: r.meta.createdAt, durationMs: r.meta.durationMs, exercise: r.meta.exercise, frames: r.frames.length, hasVideo: !!r.video }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch { return []; }
}
export async function deleteRecording(id: string): Promise<void> { try { await tx("readwrite", (s) => s.delete(id)); } catch { /* gone */ } }
