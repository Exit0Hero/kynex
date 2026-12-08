/**
 * Real-time performance test switches (PERF_DAY1.md). Each is OFF unless set in localStorage on a test device, and is
 * read once per page load. With every switch off the app behaves exactly as before.
 *   kynex-perf-light-async = "1"   light check + diagnostics brightness sample from a 32 x 24 copy made by
 *                                   createImageBitmap, instead of drawing the full camera frame into a CPU canvas
 *                                   inside the frame callback (a ~40 ms main-thread block once a second on the phone).
 *   kynex-perf-capture = "640"     ask the camera for 640 x 480 instead of 1280 x 960 (framing and landmark accuracy
 *                                   at this size are NOT validated; test devices only).
 */
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export const perfLightAsync = read("kynex-perf-light-async") === "1";
export const perfCapture640 = read("kynex-perf-capture") === "640";

/** The switches that are on, for the diagnostics (so a run's numbers can be attributed). */
export function perfSwitches(): Record<string, string> {
  const on: Record<string, string> = {};
  if (perfLightAsync) on.lightAsync = "1";
  if (perfCapture640) on.capture = "640";
  return on;
}

export const SMALL_W = 32;
export const SMALL_H = 24;

/**
 * kynex-perf-light-async: a 32 x 24 RGBA copy of the current camera picture. The browser scales the frame
 * (createImageBitmap, resolved later, outside the frame callback); only the small copy is read back.
 * Resolves null when the picture can't be read.
 */
export async function smallPicture(video: HTMLVideoElement, canvas: HTMLCanvasElement): Promise<Uint8ClampedArray | null> {
  if (typeof createImageBitmap !== "function" || video.readyState < 2) return null;
  const bmp = await createImageBitmap(video, { resizeWidth: SMALL_W, resizeHeight: SMALL_H, resizeQuality: "low" });
  try {
    if (canvas.width !== SMALL_W) canvas.width = SMALL_W;
    if (canvas.height !== SMALL_H) canvas.height = SMALL_H;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(bmp, 0, 0);
    return ctx.getImageData(0, 0, SMALL_W, SMALL_H).data;
  } finally {
    bmp.close();
  }
}
