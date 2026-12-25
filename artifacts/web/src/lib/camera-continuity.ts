/** Camera/display continuity only; no clinical decisions or inferred landmarks. */
export type Stamp = { t: number; aspect: number };
export type Point = { x: number; y: number; visibility?: number; presence?: number };
export const DISPLAY_GAP_MS = 500;
export const CAMERA_STALL_MS = 5000;
export const MAX_WORKER_AGE_MS = 250;
export function resetDisplay(previous: Stamp | null, next: Stamp, reacquired = false): boolean {
  if (reacquired) return true;
  if (!previous) return false;
  const dt = next.t - previous.t;
  return !Number.isFinite(dt) || dt <= 0 || dt >= DISPLAY_GAP_MS || Math.abs(previous.aspect - next.aspect) > .001;
}
export function observedPoint(p: Point | undefined): boolean {
  return !!p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 &&
    (p.visibility === undefined || (Number.isFinite(p.visibility) && p.visibility >= .3)) &&
    (p.presence === undefined || (Number.isFinite(p.presence) && p.presence >= .5));
}
export function workerFrameFresh(start: number, now: number, originalAspect: number, currentAspect: number,
  capture?: number | null): boolean {
  // A queued frame may already be stale before the worker starts. Use only
  // same-clock capture times. Missing or future estimates retain the start guard.
  const validCapture = typeof capture === "number" && Number.isFinite(capture) && capture >= 0 && capture <= start;
  const age = now - (validCapture ? capture : start);
  if (!Number.isFinite(start) || now < start) return false;
  return Number.isFinite(age) && age >= 0 && age <= MAX_WORKER_AGE_MS &&
    Number.isFinite(originalAspect) && originalAspect > 0 && Number.isFinite(currentAspect) && currentAspect > 0 &&
    Math.abs(originalAspect - currentAspect) <= .01;
}
/** A new camera stream or subject lock cannot inherit the previous readiness.
 * Keep the marker armed through missing/withheld poses; consume it once on
 * the first measurement frame delivered to the existing tracker. */
export class ReacquisitionReadiness {
  private required: boolean;
  constructor(reconnecting = false) { this.required = reconnecting; }
  get pending(): boolean { return this.required; }
  require(): void { this.required = true; }
  deliver<T extends object>(frame: T | null): (T & { reacquired?: boolean }) | null {
    if (!frame || !this.required) return frame;
    this.required = false;
    return { ...frame, reacquired: true };
  }
}

/** Foreground-only watchdog: absence of a body is not a stalled camera. */
export class CameraContinuity {
  private last: number;
  private visible: boolean;
  private epoch = 0;
  /** A worker result may arrive after hiding and reopening the page. */
  visibleEpoch(): number | null { return this.visible ? this.epoch : null; }
  constructor(now: number, visible: boolean) { this.last = now; this.visible = visible; }
  frame(now: number) { if (Number.isFinite(now) && now >= this.last) this.last = now; }
  visibility(now: number, visible: boolean) {
    if (visible !== this.visible) { this.epoch++; this.visible = visible; this.last = now; }
  }
  stalled(now: number): boolean {
    return this.visible && Number.isFinite(now) && now - this.last >= CAMERA_STALL_MS;
  }
}


/** One in-flight pose request. Video callbacks can continue while inference is hung.
 * A foreground timeout uses the existing single-model fallback exactly once. */
export class InferenceWatch {
  private active: {start:number;limit:number;timeout:()=>void;release:()=>void}|null=null;
  private visible=true;
  begin(now:number,timeout:()=>void,release:()=>void,limit=CAMERA_STALL_MS){
    const request={start:now,limit,timeout,release};
    this.active=request;
    return ()=>{
      if(this.active!==request)return false;
      this.active=null;
      return true;
    };
  }
  visibility(now:number,visible:boolean){
    if(visible && !this.visible && this.active)this.active.start=now;
    this.visible=visible;
  }
  poll(now:number){
    const pending=this.active;
    if(!pending || !this.visible || now-pending.start<pending.limit)return;
    this.active=null;
    pending.release();
    pending.timeout();
  }
  cancel(){
    const pending=this.active;
    this.active=null;
    pending?.release();
  }
}

/** A secondary-model snapshot can fail even on browsers exposing VideoFrame
 * (e.g. an unreadable frame during a track change). Never retry on a later
 * image for the current observation. The primary result remains valid. */
export function optionalSnapshot<T>(capture: () => T, onFailure: () => void): T | null {
  try { return capture(); }
  catch { onFailure(); return null; }
}

/** Use the exact input of the primary worker. A failed clone must skip verification,
 * never substitute the newer live picture under the older frame's timestamp. */
export function verificationFrame<T>(held: { clone(): T } | null | undefined, live: () => T, failed: () => void): T | null {
  return optionalSnapshot(held ? () => held.clone() : live, failed);
}
