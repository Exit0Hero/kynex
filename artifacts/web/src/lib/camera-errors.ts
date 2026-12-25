/**
 * Camera failures as codes, with texts in the patient's language (camera reliability C1, 19 Dec 2026;
 * docs/camera-evidence/2026-12-19_camera-reliability-criteria.md).
 *
 * The English texts of permission, unsupported, disconnected and stalled are the ones the app showed before (C1-3).
 * The error string kept for diagnostics and "Count by tapping instead" stays English (C1-5); screens show `cameraErrorText`.
 */
export type CameraErrorCode = "permission" | "in-use" | "not-found" | "unsupported" | "disconnected" | "stalled" | "graphics" | "other";

/** Errors the camera hook raises itself (not from the browser). */
export class CameraFailure extends Error {
  readonly code: CameraErrorCode;
  constructor(code: CameraErrorCode, message: string = CAMERA_ERROR_TEXT[code].en) {
    super(message);
    this.code = code;
    this.name = "CameraFailure";
  }
}

const BY_NAME: Record<string, CameraErrorCode> = {
  NotAllowedError: "permission",
  SecurityError: "permission",
  PermissionDeniedError: "permission",
  NotReadableError: "in-use",
  TrackStartError: "in-use",
  AbortError: "in-use",
  NotFoundError: "not-found",
  DevicesNotFoundError: "not-found",
  OverconstrainedError: "not-found",
  ConstraintNotSatisfiedError: "not-found",
};

/** C1-1: one code for every failure. */
export function cameraErrorCode(e: unknown): CameraErrorCode {
  if (e instanceof CameraFailure) return e.code;
  // Even CPU inference may need a browser graphics context to import video frames.
  if (e instanceof Error && /\bactiveTexture\b|\bWebGL(?:2)? context (?:lost|unavailable)\b/i.test(e.message)) return "graphics";
  const name = typeof e === "object" && e !== null && "name" in e ? String((e as { name: unknown }).name) : "";
  return BY_NAME[name] ?? "other";
}

export const CAMERA_ERROR_TEXT: Record<CameraErrorCode, { en: string; hi: string }> = {
  permission: {
    en: "Camera permission was refused. Allow the camera for this site in the browser settings, then try again.",
    hi: "कैमरे की अनुमति नहीं मिली। ब्राउज़र की सेटिंग में इस साइट के लिए कैमरा चालू करें, फिर दोबारा कोशिश करें।",
  },
  "in-use": {
    en: "The camera is busy. Close other apps or tabs that use the camera, then try again.",
    hi: "कैमरा किसी और ऐप में चल रहा है। कैमरा इस्तेमाल करने वाले दूसरे ऐप या टैब बंद करें, फिर दोबारा कोशिश करें।",
  },
  "not-found": {
    en: "No camera was found. Connect a camera or allow one for this site, then try again.",
    hi: "कोई कैमरा नहीं मिला। कैमरा जोड़ें या इस साइट के लिए कैमरा चालू करें, फिर दोबारा कोशिश करें।",
  },
  unsupported: {
    en: "This browser can't use the camera. Open Kynex in Chrome, Edge or Safari.",
    hi: "यह ब्राउज़र कैमरा इस्तेमाल नहीं कर सकता। Kynex को Chrome, Edge या Safari में खोलें।",
  },
  disconnected: {
    en: "Camera disconnected. Use manual counting or finish the exercise.",
    hi: "कैमरा बंद हो गया। टैप करके गिनें या एक्सरसाइज़ पूरी करें।",
  },
  stalled: {
    en: "Camera stopped supplying frames. Use manual counting or finish the exercise.",
    hi: "कैमरे से तस्वीर आनी बंद हो गई। टैप करके गिनें या एक्सरसाइज़ पूरी करें।",
  },
  graphics: {
    en: "This browser couldn't process the camera picture. Try a different browser or device.",
    hi: "यह ब्राउज़र कैमरे की तस्वीर नहीं पढ़ सका। दूसरे ब्राउज़र या डिवाइस पर कोशिश करें।",
  },
  other: {
    en: "Couldn't start the camera.",
    hi: "कैमरा शुरू नहीं हो सका।",
  },
};

/** The text a screen shows (C1-2). Codes raised while tracking keep the "Camera tracking stopped" lead-in. */
export function cameraErrorText(code: CameraErrorCode, lang: "en" | "hi"): string {
  const body = CAMERA_ERROR_TEXT[code][lang];
  if (code === "disconnected" || code === "stalled") {
    return lang === "en" ? `Camera tracking stopped: ${body}` : `कैमरा ट्रैकिंग रुक गई: ${body}`;
  }
  return body;
}

/** C2: at most one automatic camera restart per RECONNECT_WINDOW_MS; a start asked for by the screen resets it. */
export const RECONNECT_WINDOW_MS = 30_000;

export class ReconnectBudget {
  private lastAt: number | null = null;
  /** A start the patient or screen asked for (C2-3). */
  reset(): void {
    this.lastAt = null;
  }
  /** Whether a drop at `now` may restart the camera by itself; records the restart when it may (C2-1, C2-2). */
  take(now: number): boolean {
    if (!Number.isFinite(now)) return false;
    if (this.lastAt !== null && now - this.lastAt < RECONNECT_WINDOW_MS) return false;
    this.lastAt = now;
    return true;
  }
}
