/**
 * P5.1 replay harness: runs a landmark stream through the app's REAL live path pieces (PoseIntegrity -> JointJumpGuard
 * -> SecondaryVerifier with a SecondaryClient) where only the worker is replaced: a fake transport answers each
 * inference request after `latencyMs` with MoveNet-format output encoded from `candidateFor(frame)` (the real MoveNet
 * output for that frame, or a simulated secondary). Confirmations feed JointJumpGuard.confirm exactly as pose.ts does.
 */
import { PoseIntegrity } from "../../artifacts/web/src/lib/pose-integrity.ts";
import { JointJumpGuard } from "../../lib/motion-experimental/src/joint-jump.ts";
import { SecondaryClient, type FromSecondary, type SecondaryTransport, type ToSecondary } from "../../lib/motion-experimental/src/secondary/client.ts";
import { SecondaryVerifier } from "../../lib/motion-experimental/src/secondary/verifier.ts";
import { COCO_TO_MEDIAPIPE, letterbox } from "../../lib/motion-experimental/src/secondary/adapters.ts";
import type { Point3, PoseFrame } from "../../lib/motion-experimental/src/types.ts";

const W = 640, H = 480;
function encode(pts: Point3[], roi: { x: number; y: number; width: number; height: number }, size = 192): Float32Array {
  const box = letterbox(roi.width * W, roi.height * H, size);
  const v = new Float32Array(51);
  COCO_TO_MEDIAPIPE.forEach((i, c) => {
    const p = pts[i];
    if (!p || !Number.isFinite(p.x)) return; // score 0: not observed
    v[c * 3] = (((p.y - roi.y) / roi.height) * box.height + box.y) / size;
    v[c * 3 + 1] = (((p.x - roi.x) / roi.width) * box.width + box.x) / size;
    v[c * 3 + 2] = p.visibility ?? 0.9;
  });
  return v;
}

export interface AssistedOptions { latencyMs?: number; costMs?: number; robust?: boolean; guard?: () => JointJumpGuard; verify?: boolean }

export async function runAssisted(frames: PoseFrame[], candidateFor: (f: PoseFrame) => Point3[] | null, o: AssistedOptions = {}) {
  const latency = o.latencyMs ?? 100;
  const queue: { due: number; msg: FromSecondary }[] = [];
  let cb: (m: FromSecondary) => void = () => {};
  const byT = new Map(frames.map((f) => [f.t, f] as const));
  const transport: SecondaryTransport = {
    post: (m: ToSecondary) => {
      queueMicrotask(() => queue.sort((a, b) => a.due - b.due));
      if (m.type === "load") queue.push({ due: -Infinity, msg: { type: "loaded", kind: m.kind, session: m.session, loadMs: 1, backend: "replay" } });
      if (m.type === "infer") {
        const src = byT.get(m.t);
        const pts = src ? candidateFor(src) : null;
        queue.push({ due: m.t + latency, msg: pts && m.roi
          ? { type: "result", kind: m.kind, id: m.id, session: m.session, t: m.t, inferMs: latency, width: W, height: H, keypoints: encode(pts, m.roi), roi: m.roi }
          : { type: "infer-error", kind: m.kind, id: m.id, session: m.session, message: "no secondary output" } });
      }
    },
    onMessage: (c) => { cb = c; },
    // (queue kept sorted by due time below)
    terminate: () => {},
  };
  // Manual timers on the stream's clock: the client's timeouts never fire (latency < timeout).
  const client = new SecondaryClient(() => transport, { setTimer: () => 0, clearTimer: () => {} });
  client.begin();
  // Relaxed frame-gap budget: these replays include 10 fps and frozen schedules; cost is fixed and within budget.
  const verifier = o.verify === false ? null : new SecondaryVerifier(client, { kinds: ["movenet-lightning"], need: { requiredJoints: [13, 14, 15, 16, 25, 26, 27, 28] }, robustIdentity: o.robust ?? true, preload: true, budgets: { frameGapMs: 400 } });
  const integ = new PoseIntegrity();
  const guard = (o.guard ?? (() => new JointJumpGuard({ adaptive: true, secondaryAssisted: true })))();
  const out: PoseFrame[] = [];
  let flagged = 0, confirms = 0, vetoes = 0;
  const flush = (t: number) => {
    while (queue.length && queue[0]!.due <= t) cb(queue.shift()!.msg);
  };
  const drain = () => new Promise<void>((r) => setImmediate(r)); // let the verifier's promise callbacks run
  for (const f of frames) {
    if (queue.length && queue[0]!.due <= f.t) { flush(f.t); await drain(); }
    const intact = integ.apply(f);
    const g = guard.apply(intact);
    let checked = g.frame;
    if (verifier) {
      const v = verifier.step(intact, checked, { costMs: o.costMs ?? 30, jumped: g.jumped }, () => ({ close() {} }));
      checked = v.frame;
      if (v.confirmed.length) { guard.confirm(v.confirmed, f.t); confirms++; }
      if (v.verdict?.confirmed.length) guard.confirmAt(v.verdict.confirmed, v.verdict.sourceT);
      if (v.vetoed.length) vetoes++;
    }
    if (g.jumped.length) flagged++;
    out.push(checked);
  }
  return { out, flagged, confirms, vetoes, dispatches: verifier?.stats.dispatches ?? 0 };
}
