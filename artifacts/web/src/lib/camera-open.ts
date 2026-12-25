/**
 * Opens the camera (24 Dec 2026). With the cameraFps30 test switch it first asks for at least 30 frames a second; any
 * refusal (OverconstrainedError on cameras that cannot, or anything else) falls back to the normal request, so the
 * switch can never stop the camera from starting. A permission refusal is not retried: it would only fail again.
 */
export type CameraFacing = "user" | "environment";
export type GetUserMedia = (c: MediaStreamConstraints) => Promise<MediaStream>;

export function videoRequest(facingMode: CameraFacing): MediaTrackConstraints {
  // 4:3 uses the whole sensor (16:9 crops the top and bottom off), so more of the body fits (approved 3 Dec).
  return { facingMode, aspectRatio: { ideal: 4 / 3 }, width: { ideal: 1280 }, height: { ideal: 960 }, frameRate: { ideal: 30 } };
}

export async function openCamera(gum: GetUserMedia, facingMode: CameraFacing, fps30: boolean, note: (outcome: string) => void = () => {}): Promise<MediaStream> {
  const normal = videoRequest(facingMode);
  if (!fps30) return gum({ video: normal, audio: false });
  try {
    const media = await gum({ video: { ...normal, frameRate: { min: 30, ideal: 30 } }, audio: false });
    note("granted");
    return media;
  } catch (e) {
    const name = e instanceof Error ? e.name : "refused";
    note(name);
    if (name === "NotAllowedError" || name === "SecurityError") throw e;
    return gum({ video: normal, audio: false });
  }
}
