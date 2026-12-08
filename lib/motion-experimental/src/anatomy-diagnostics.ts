import type { AnatomicalFrame, AnatomicalName, AnatomicalPoint } from "./anatomy.ts";

export type MarkState = "model" | "derived" | "low-score" | "unknown-score";
export interface DiagnosticMark { name: AnatomicalName; x: number; y: number; state: MarkState }

/** Display-only score bin. A model score is not calibrated anatomical accuracy. */
export function markState(p: AnatomicalPoint, scoreFloor: number): MarkState | null {
  if (!p.inFrame || !p.image || p.provenance === "unavailable") return null;
  const scores = p.detectorScore !== null ? [p.detectorScore] : [p.visibility, p.presence];
  if (scores.some(v => v !== null && v < scoreFloor)) return "low-score";
  if (scores.some(v => v === null)) return "unknown-score";
  return p.provenance === "derived" ? "derived" : "model";
}

/** Map normalized, unmirrored pose points to an object-contain canvas, including letterboxing. */
export function diagnosticMarks(frame: AnatomicalFrame, width: number, height: number, videoWidth: number, videoHeight: number, mirror: boolean, scoreFloor = 0.5): DiagnosticMark[] {
  if (![width, height, videoWidth, videoHeight].every(v => Number.isFinite(v) && v > 0) || !Number.isFinite(scoreFloor) || scoreFloor < 0 || scoreFloor > 1) return [];
  const scale = Math.min(width / videoWidth, height / videoHeight);
  const dw = videoWidth * scale, dh = videoHeight * scale, ox = (width - dw) / 2, oy = (height - dh) / 2;
  const result: DiagnosticMark[] = [];
  for (const name of Object.keys(frame.points) as AnatomicalName[]) {
    const point = frame.points[name], state = markState(point, scoreFloor);
    if (!state || !point.image) continue;
    result.push({ name, x: ox + (mirror ? 1 - point.image.x : point.image.x) * dw, y: oy + point.image.y * dh, state });
  }
  return result;
}
