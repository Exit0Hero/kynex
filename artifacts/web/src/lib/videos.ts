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
  /**
   * V2: present only when the camera was restarted during the exercise: every segment in order (`blob` is the first).
   * Segment start times are on the outline's clock.
   */
  segments?: VideoSegment[];
  /**
   * Approved recap (24 Dec 2026): the saved reps' and form faults' clock (ms from the track start) plus this offset gives
   * the exercise clock above. Absent in older videos, which then show no recap markers.
   */
  trackOffsetMs?: number;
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

/** One continuous piece of an exercise video; `startMs` is on the exercise clock (the outline's clock). */
export interface VideoSegment {
  blob: Blob;
  startMs: number;
}

/** What CameraRecorder.stop() returns: the segments in order (one unless the camera was restarted). */
export interface RecordedVideo {
  segments: VideoSegment[];
}

/** Records locally while an exercise runs. Never block treatment completion on a
 * failed recorder, and bound optional video memory independently of movement tracking.
 * V1-V5 (docs/camera-evidence/2026-12-20_recording-across-reconnect-criteria.md): when the camera is restarted the
 * old stream ends; what it recorded is kept as a segment and recording continues on the new stream (resume). */
const MAX_VIDEO_BYTES = 128 * 1024 * 1024;
const STOP_TIMEOUT_MS = 4000;
export class CameraRecorder {
  private rec: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  /** Bytes of every segment together (V4). */
  private bytes = 0;
  private generation = 0;
  private stopping: Promise<RecordedVideo | null> | null = null;
  private cancelStop: (() => void) | null = null;
  /** Closed segments (V1); the open one is `rec` + `chunks`. */
  private done: VideoSegment[] = [];
  private segStart = 0;
  private stream: MediaStream | null = null;
  outline: number[][] = [];
  private t0 = 0;
  private begun = false;
  /** performance.now() when recording began (the exercise clock's zero); null before it starts. */
  get startedAt(): number | null { return this.t0 > 0 ? this.t0 : null; }

  start(stream: MediaStream | null) {
    if (!stream?.active || this.rec || this.stopping || typeof MediaRecorder === "undefined") return;
    this.chunks = [];
    this.bytes = 0;
    this.outline = [];
    this.done = [];
    this.t0 = performance.now();
    this.begun = true;
    this.open(stream);
  }

  /**
   * V1: the camera was restarted on `stream`. Keeps what the previous stream recorded as a segment and records the new
   * stream as the next one. No-op before start(), after stop()/discard(), or when `stream` is the one being recorded.
   */
  resume(stream: MediaStream | null) {
    if (!this.begun || this.stopping || !stream?.active || stream === this.stream || typeof MediaRecorder === "undefined") return;
    this.closeSegment();
    if (this.begun) this.open(stream);
  }

  private open(stream: MediaStream) {
    const generation = ++this.generation;
    const type = ["video/webm;codecs=vp9", "video/webm", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
    try {
      const rec = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 900_000 });
      this.rec = rec;
      this.stream = stream;
      this.chunks = [];
      this.segStart = Math.round(performance.now() - this.t0);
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

  /** V5: detaches the open recorder (no handler of it runs again) and keeps what it recorded as a segment. */
  private closeSegment() {
    const rec = this.rec;
    this.rec = null;
    this.stream = null;
    this.generation++;
    if (rec) {
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      try { if (rec.state !== "inactive") rec.stop(); } catch { /* best effort */ }
      if (this.chunks.length) this.done.push({ blob: new Blob(this.chunks, { type: rec.mimeType || "video/webm" }), startMs: this.segStart });
    }
    this.chunks = [];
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
    this.stream = null;
    this.begun = false;
    this.cancelStop?.();
    this.chunks = [];
    this.done = [];
    this.bytes = 0;
    this.outline = [];
    if (rec) {
      rec.ondataavailable = null;
      rec.onstop = null;
      rec.onerror = null;
      try { if (rec.state !== "inactive") rec.stop(); } catch { /* best effort */ }
    }
  }

  stop(): Promise<RecordedVideo | null> {
    if (this.stopping) return this.stopping;
    const rec = this.rec;
    const settleWith = (segments: VideoSegment[]): RecordedVideo | null => (segments.length ? { segments } : null);
    if (!rec || rec.state === "inactive") {
      // The open stream may have ended by itself (camera dropped): what it recorded is still a segment (V1).
      this.closeSegment();
      const out = settleWith(this.done);
      const outline = this.outline;
      this.discard();
      if (out) this.outline = outline;
      return Promise.resolve(out);
    }
    const generation = this.generation;
    let settle: (value: RecordedVideo | null) => void = () => {};
    const result = new Promise<RecordedVideo | null>(resolve => { settle = resolve; });
    this.stopping = result;
    let timer: ReturnType<typeof setTimeout>;
    let settled = false;
    const finish = (video: RecordedVideo | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      this.cancelStop = null;
      rec.onstop = null;
      rec.ondataavailable = null;
      rec.onerror = null;
      this.rec = null;
      this.stream = null;
      this.begun = false;
      this.chunks = [];
      this.done = [];
      this.bytes = 0;
      if (!video) this.outline = [];
      this.stopping = null;
      settle(video);
    };
    this.cancelStop = () => finish(null);
    const segStart = this.segStart;
    rec.onstop = () => {
      try {
        const last = generation === this.generation && this.chunks.length
          ? [{ blob: new Blob(this.chunks, { type: rec.mimeType || "video/webm" }), startMs: segStart }] : [];
        finish(generation === this.generation ? settleWith([...this.done, ...last]) : null);
      } catch { finish(null); }
    };
    timer = setTimeout(() => this.discard(), STOP_TIMEOUT_MS);
    try { rec.stop(); } catch { this.discard(); }
    return result;
  }
}

/** V2: the pieces to play, in order. A video saved without `segments` is one piece starting at 0 (as before). */
export function playbackSegments(v: Pick<StoredVideo, "blob" | "segments">): VideoSegment[] {
  return v.segments && v.segments.length ? v.segments : [{ blob: v.blob, startMs: 0 }];
}

/** V2: the outline sample shown at `ms` on the exercise clock (the last sample at or before it; the first before any). */
export function outlineAt(outline: number[][], ms: number): number[] | undefined {
  let sample = outline[0];
  for (const s of outline) {
    if (s[0]! > ms) break;
    sample = s;
  }
  return sample;
}
