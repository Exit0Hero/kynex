/** Browser-clock time to completion of canvas drawing, not sensor-to-photon latency. */
export interface DrawTimeInput { t0:number; capture:number|null; captureSource:string|null; inferMs:number }
export function drawTiming(timing:DrawTimeInput, drawnAt:number) {
  const valid = (t:number|null):t is number => t!==null && Number.isFinite(t) && t>=0 && t<=drawnAt;
  const inference = Number.isFinite(timing.inferMs) && timing.inferMs>=0 ? timing.inferMs : null;
  const inferToDraw = valid(timing.t0) ? drawnAt-timing.t0 : null;
  // Receive timestamps are not sensor capture timestamps; never pool them.
  const fromCamera = valid(timing.capture) && valid(timing.t0) && timing.capture<=timing.t0 ? drawnAt-timing.capture : null;
  return { inference, inferToDraw, captureToDraw:timing.captureSource==="captureTime"?fromCamera:null,
    receiveToDraw:timing.captureSource==="receiveTime"?fromCamera:null };
}
