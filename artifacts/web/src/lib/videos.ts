/**
 * Exercise videos are kept ON THIS PHONE ONLY (the browser's own storage, IndexedDB).
 * They are never uploaded: Kynex's server only gets the measurements. Clearing the browser's
 * site data, or another phone, means the video isn't there.
 */
const DB = "kynex-videos";
const STORE = "videos";

export interface StoredVideo {
  /** The saved exercise result this video belongs to. */
  id: string;
  blob: Blob;
  /** The camera faced the patient (front camera), so the picture was mirrored on screen. */
  mirrored: boolean;
  /** Body outline for playback: [timeMs, x0, y0, x1, y1, ...] per sample, image coordinates 0..1. */
  outline: number[][];
  savedAt: number;
}

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: "id" });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveVideo(v: StoredVideo): Promise<boolean> {
  try {
    const db = await open();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(v);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    // Ask the browser not to clear these when space runs low (it may still say no).
    void navigator.storage?.persist?.();
    return true;
  } catch {
    return false;
  }
}

export async function getVideo(id: string): Promise<StoredVideo | null> {
  try {
    const db = await open();
    return await new Promise((resolve) => {
      const req = db.transaction(STORE).objectStore(STORE).get(id);
      req.onsuccess = () => resolve((req.result as StoredVideo | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

/** Deletes every exercise video kept on this phone (restarting the assessment wipes everything). */
export async function clearVideos(): Promise<void> {
  try {
    const db = await open();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* no videos on this phone */
  }
}

/** Records locally while an exercise runs. Never block treatment completion on a
 * failed recorder, and bound optional video memory independently of movement tracking. */
const MAX_VIDEO_BYTES = 128 * 1024 * 1024;
const STOP_TIMEOUT_MS = 4000;
export class CameraRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private bytes = 0;
  private generation = 0;
  private stopping: Promise<Blob | null> | null = null;
  private cancelStop: (() => void) | null = null;
  outline: number[][] = [];
  private t0 = 0;

  start(stream: MediaStream | null) {
    if (!stream?.active || this.rec || this.stopping || typeof MediaRecorder === "undefined") return;
    const generation = ++this.generation;
    const type = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    try {
      const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 900_000 });
      this.rec = rec;
      this.chunks = [];
      this.bytes = 0;
      this.outline = [];
      this.t0 = performance.now();
      rec.ondataavailable = (e) => {
        if (generation !== this.generation || !e.data.size) return;
        if (this.bytes + e.data.size > MAX_VIDEO_BYTES) {
          // A partial recording must not be presented as a complete exercise.
          this.discard();
          return;
        }
        this.bytes += e.data.size;
        this.chunks.push(e.data);
      };
      rec.onerror = () => this.discard();
      rec.start(1000);
    } catch {
      this.discard();
    }
  }

  mark(points: { x: number; y: number }[]) {
    if (!this.rec || this.rec.state !== "recording") return;
    const t = performance.now() - this.t0;
    const last = this.outline.at(-1);
    if (last && t - last[0]! < 100) return;
    this.outline.push([Math.round(t), ...points.flatMap((p) => [Math.round(p.x * 1000) / 1000, Math.round(p.y * 1000) / 1000])]);
  }

  get recording() { return this.rec?.state === "recording"; }

  /** Abandoned exercise or recorder failure: release all video references. */
  discard() {
    this.generation++;
    const rec = this.rec;
    this.rec = null;
    this.cancelStop?.();
    this.chunks = [];
    this.bytes = 0;
    this.outline = [];
    if (rec) {
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      try { if (rec.state !== "inactive") rec.stop(); } catch { /* best effort */ }
    }
  }

  stop(): Promise<Blob | null> {
    if (this.stopping) return this.stopping;
    const rec = this.rec;
    if (!rec || rec.state === "inactive") {
      this.discard();
      return Promise.resolve(null);
    }
    const generation = this.generation;
    let settle: (value: Blob | null) => void = () => {};
    const result = new Promise<Blob | null>(resolve => { settle = resolve; });
    this.stopping = result;
    let timer: ReturnType<typeof setTimeout>;
    let settled = false;
    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      this.cancelStop = null;
      rec.onstop = null;
      rec.ondataavailable = null;
      rec.onerror = null;
      this.rec = null;
      this.chunks = [];
      this.bytes = 0;
      if (!blob) this.outline = [];
      this.stopping = null;
      settle(blob);
    };
    this.cancelStop = () => finish(null);
    rec.onstop = () => {
      try {
        finish(generation === this.generation && this.chunks.length
          ? new Blob(this.chunks, { type: rec.mimeType || "video/webm" }) : null);
      } catch { finish(null); }
    };
    timer = setTimeout(() => this.discard(), STOP_TIMEOUT_MS);
    try { rec.stop(); } catch { this.discard(); }
    return result;
  }
}
