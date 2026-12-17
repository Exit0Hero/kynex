/** Rate-limited experimental capture; one bitmap creation in flight, no catch-up bursts. */
export interface LiveFrame<I> { frameId: number; t: number; image: I; width: number; height: number }
export interface LiveCapturePorts<I> {
  now(): number;
  sleep(ms: number): Promise<void>;
  capture(frameId: number, t: number): Promise<LiveFrame<I> | null>;
  submit(frame: LiveFrame<I>): void;
  release(image: I): void;
}
export async function pumpLiveFrames<I>(ports: LiveCapturePorts<I>, signal: AbortSignal, durationMs: number, periodMs: number): Promise<number> {
  if (!Number.isFinite(durationMs) || durationMs <= 0 || !Number.isFinite(periodMs) || periodMs < 20) throw Error("Invalid capture timing");
  const end = ports.now() + durationMs;
  let next = ports.now(), frameId = 0, lastT = -Infinity;
  while (!signal.aborted && ports.now() < end) {
    const wait = next - ports.now();
    if (wait > 0) await ports.sleep(wait);
    const t = ports.now();
    if (signal.aborted || t >= end) break;
    if (t <= lastT) { next = lastT + periodMs; continue; }
    lastT = t;
    next = t + periodMs;
    const frame = await ports.capture(frameId, t);
    if (!frame) continue;
    if (signal.aborted || ports.now() >= end) { ports.release(frame.image); break; }
    ports.submit(frame); // ownership transfers to orchestrator here
    frameId++;
    // A slow bitmap creation may miss intervals; never submit a backlog.
    next = Math.max(next, ports.now());
  }
  return frameId;
}
