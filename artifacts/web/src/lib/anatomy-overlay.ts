import { anatomicalFrameFromMediaPipe, diagnosticMarks, type MarkState } from "@kynex/motion-experimental";
import type { PoseFrame } from "@kynex/motion";

const COLORS: Record<MarkState, string> = { model: "#54e2d6", derived: "#a5e8ff", "low-score": "#ffc35c", "unknown-score": "#eeeeee" };

/** Draw diagnostic points from the display-filtered pose. No new inference, data capture or scoring. */
export function drawAnatomyOverlay(ctx: CanvasRenderingContext2D, frame: PoseFrame, w: number, h: number, vw: number, vh: number, mirror: boolean): void {
  const marks = diagnosticMarks(anatomicalFrameFromMediaPipe(frame), w, h, vw, vh, mirror);
  const radius = Math.max(2, Math.min(w, h) / 180);
  ctx.save();
  try {
    ctx.lineWidth = Math.max(1.5, radius * 0.5);
    for (const point of marks) {
      ctx.fillStyle = COLORS[point.state];
      ctx.strokeStyle = COLORS[point.state];
      ctx.beginPath();
      ctx.arc(point.x, point.y, point.state === "model" ? radius : radius * 1.25, 0, Math.PI * 2);
      if (point.state === "model") ctx.fill(); else ctx.stroke();
    }
  } finally { ctx.restore(); }
}
