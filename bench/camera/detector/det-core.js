// DEVELOPMENT DIAGNOSTIC ONLY (25 Dec 2026, docs/camera-evidence/2026-12-25_light-detector-criteria.md).
// Shared pre/post-processing for the two COCO person-detector candidates (Apache-2.0, official ONNX files):
//   picodet_xs_320_coco_lcnet / picodet_s_320_coco_lcnet (PaddleDetection): 4 score maps [1,HW,80] + 4 box maps [1,HW,32]
//   nanodet-plus-m_320 (RangiLyu/nanodet): one tensor [1,2125,112] = 80 scores (sigmoid) + 4x8 distance logits
// Only the COCO "person" class (index 0) is used. Images never leave the device.
export const SIZE = 320, STRIDES = [8, 16, 32, 64], REG = 8;
export function preprocess(rgba, kind) {
  // rgba: Uint8ClampedArray of SIZE*SIZE*4 (already resized to 320x320, aspect not kept, as both trainings do)
  const n = SIZE * SIZE, out = new Float32Array(3 * n);
  if (kind === "nanodet") { // BGR, 0-255, mean/std from config/nanodet-plus-m_320.yml
    const m = [103.53, 116.28, 123.675], s = [57.375, 57.12, 58.395];
    for (let i = 0; i < n; i++) { out[i] = (rgba[4 * i + 2] - m[0]) / s[0]; out[n + i] = (rgba[4 * i + 1] - m[1]) / s[1]; out[2 * n + i] = (rgba[4 * i] - m[2]) / s[2]; }
  } else { // PicoDet reader: RGB, /255, ImageNet mean/std
    const m = [0.485, 0.456, 0.406], s = [0.229, 0.224, 0.225];
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (rgba[4 * i + c] / 255 - m[c]) / s[c];
  }
  return out;
}
const sig = (x) => 1 / (1 + Math.exp(-x));
function dist(logits, o) { // softmax over REG bins -> expected distance (in stride units)
  let mx = -Infinity; for (let k = 0; k < REG; k++) mx = Math.max(mx, logits[o + k]);
  let sum = 0, e = 0; for (let k = 0; k < REG; k++) { const w = Math.exp(logits[o + k] - mx); sum += w; e += w * k; }
  return e / sum;
}
/** outputs: name -> {data, dims}; returns person boxes [x1,y1,x2,y2,score] in 0..1 after NMS. */
export function decode(outputs, kind, names, thr = 0.4, iou = 0.5) {
  const boxes = [];
  const push = (score, cx, cy, d, o, stride) => {
    if (score < thr) return;
    const l = dist(d, o) * stride, t = dist(d, o + REG) * stride, r = dist(d, o + 2 * REG) * stride, b = dist(d, o + 3 * REG) * stride;
    boxes.push([(cx - l) / SIZE, (cy - t) / SIZE, (cx + r) / SIZE, (cy + b) / SIZE, score]);
  };
  if (kind === "nanodet") {
    const d = outputs[names[0]].data; let row = 0;
    for (const s of STRIDES) { const w = Math.ceil(SIZE / s); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++, row++) { const o = row * 112; push(d[o], x * s, y * s, d, o + 80, s); } }
  } else {
    // names: 4 score outputs then 4 box outputs, in stride order
    STRIDES.forEach((s, li) => {
      const sc = outputs[names[li]].data, bx = outputs[names[li + 4]].data, w = Math.ceil(SIZE / s);
      const raw = sc.some((v) => v < 0 || v > 1); // tolerate logits or probabilities
      for (let y = 0, i = 0; y < w; y++) for (let x = 0; x < w; x++, i++) push(raw ? sig(sc[i * 80]) : sc[i * 80], (x + 0.5) * s, (y + 0.5) * s, bx, i * 32, s);
    });
  }
  boxes.sort((a, b) => b[4] - a[4]);
  const keep = [];
  for (const bb of boxes) {
    if (keep.every((k) => { const ix = Math.max(0, Math.min(k[2], bb[2]) - Math.max(k[0], bb[0])), iy = Math.max(0, Math.min(k[3], bb[3]) - Math.max(k[1], bb[1])); const inter = ix * iy; return inter / ((k[2] - k[0]) * (k[3] - k[1]) + (bb[2] - bb[0]) * (bb[3] - bb[1]) - inter) < iou; })) keep.push(bb);
    if (keep.length >= 6) break;
  }
  return keep;
}
