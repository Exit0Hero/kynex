/**
 * Neck tracking stage 1 (docs/camera-evidence/2026-12-12_neck-face-shadow-criteria.md): the existing MediaPipe face
 * landmarker (regional worker) runs beside neck sessions and only RECORDS head angles in the camera diagnostics.
 * It never changes counting, feedback or saved results; the full-body pipeline stays in charge.
 */
import type { FromRegional, ToRegional } from "./regional/regional.worker.ts";

export const FACE_SHADOW_EXERCISES: readonly string[] = ["neck-rotation", "neck-side-bend", "chin-tuck"];
/** NS3: at most 5 face requests per second. */
export const FACE_SHADOW_INTERVAL_MS = 200;

export interface HeadAngles { yaw: number; pitch: number; roll: number }
const DEG = 180 / Math.PI;
const r1 = (v: number) => Math.round(v * 10) / 10 + 0; // + 0: no "-0"

/** NS4: yaw (turn), pitch (nod), roll (side bend) in degrees from MediaPipe's 4x4 column-major facial transformation matrix. */
export function headAngles(m: readonly number[]): HeadAngles | null {
  if (m.length < 16) return null;
  const r00 = m[0]!, r10 = m[1]!, r20 = m[2]!, r21 = m[6]!, r22 = m[10]!;
  return { yaw: r1(Math.asin(Math.max(-1, Math.min(1, -r20))) * DEG), pitch: r1(Math.atan2(r21, r22) * DEG), roll: r1(Math.atan2(r10, r00) * DEG) };
}

export interface FaceSample { t: number; face: boolean; angles: HeadAngles | null; shoulders: boolean; inferMs: number }
export interface FaceShadowTransport { post(m: ToRegional, transfer?: Transferable[]): void; onMessage(cb: (m: FromRegional) => void): void; onFailure(cb: (message: string) => void): void; terminate(): void }
export interface FaceShadowDeps {
  transport: () => FaceShadowTransport;
  grab: () => Promise<ImageBitmap | null>;
  record: (kind: string, value: unknown) => void;
  base: string;
}

export class FaceShadow {
  private tr: FaceShadowTransport | null = null;
  private state: "loading" | "ready" | "failed" | "stopped" = "loading";
  private inFlight: { id: number; t: number; shoulders: boolean } | null = null;
  private lastSent = -Infinity;
  private nextId = 1;
  readonly samples: FaceSample[] = [];
  private readonly deps: FaceShadowDeps;
  constructor(deps: FaceShadowDeps) {
    this.deps = deps;
    try {
      this.tr = deps.transport();
      this.tr.onMessage((m) => this.receive(m));
      this.tr.onFailure((msg) => this.fail(msg));
      this.tr.post({ type: "load", kind: "mp-face", base: deps.base, delegate: "CPU" });
    } catch (e) {
      this.fail(e instanceof Error ? e.message : String(e));
    }
  }
  get status() { return this.state; }

  /** Called on each body-pose frame; sends at most one request per interval and never while one is in flight (NS3). */
  tick(now: number, shoulders: boolean): void {
    if (this.state !== "ready" || this.inFlight || now - this.lastSent < FACE_SHADOW_INTERVAL_MS) return;
    this.lastSent = now;
    const id = this.nextId++;
    this.inFlight = { id, t: now, shoulders };
    this.deps.grab().then(
      (img) => {
        if (this.state !== "ready" || !img) { img?.close(); if (this.inFlight?.id === id) this.inFlight = null; return; }
        this.tr!.post({ type: "infer", id, kind: "mp-face", images: [img] }, [img]);
      },
      () => { if (this.inFlight?.id === id) this.inFlight = null; },
    );
  }

  private receive(m: FromRegional): void {
    if (this.state === "stopped" || this.state === "failed") return;
    if (m.type === "loaded" && m.kind === "mp-face") { this.state = "ready"; this.deps.record("face-shadow", { state: "ready", loadMs: Math.round(m.ms) }); return; }
    if (m.type === "load-error") return this.fail(m.message);
    if (m.type === "error" && m.id === this.inFlight?.id) return this.fail(m.message);
    if (m.type !== "result" || m.id !== this.inFlight?.id) return;
    const face = m.perImage[0]?.face ?? null;
    const s: FaceSample = { t: this.inFlight.t, face: !!face, angles: face?.matrix ? headAngles(face.matrix) : null, shoulders: this.inFlight.shoulders, inferMs: Math.round(m.inferMs) };
    this.inFlight = null;
    this.samples.push(s);
    this.deps.record("face", s);
  }

  /** NS6: recorded once; only the shadow stops. */
  private fail(message: string): void {
    if (this.state === "failed" || this.state === "stopped") return;
    this.state = "failed";
    this.inFlight = null;
    this.deps.record("face-shadow", { state: "failed", message });
    this.tr?.terminate();
    this.tr = null;
  }

  /** NS7. */
  stop(): void {
    if (this.state === "stopped") return;
    const had = this.samples.length;
    this.state = "stopped";
    this.tr?.terminate();
    this.tr = null;
    this.deps.record("face-shadow", { state: "stopped", samples: had, found: this.samples.filter((s) => s.face).length });
  }
}

/** NS1. */
export const faceShadowWanted = (exerciseId: string, experimental: boolean) => experimental && FACE_SHADOW_EXERCISES.includes(exerciseId);
