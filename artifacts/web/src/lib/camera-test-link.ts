import { setDiag } from "./camera-diag.ts";
import { setSwitchOverride } from "./camera-switches.ts";

/** Consume each test flag exactly once, preserving unrelated query parameters and the route. */
export function cameraTestLink(href: string, allowed: boolean): string | null {
  if (!allowed) return null;
  const url = new URL(href);
  const consume = (key: string, apply: (value: string) => void) => {
    const value = url.searchParams.get(key);
    if (value === null) return;
    url.searchParams.delete(key);
    apply(value);
  };
  consume("camdiag", v => setDiag(v === "1"));
  consume("camstab", v => setSwitchOverride("displayStabiliser", v === "1"));
  consume("camlegs", v => setSwitchOverride("displayLegIdentity", v === "1"));
  consume("camfps", v => setSwitchOverride("cameraFps30", v === "30"));
  consume("camaq", v => setSwitchOverride("asyncQuality", v === "1"));
  consume("camhr", v => setSwitchOverride("hardenedReacquisition", v === "1"));
  consume("camef", v => setSwitchOverride("eagerFrames", v === "1"));
  consume("camhy", v => setSwitchOverride("hybridDetector", v === "1"));
  // 27 Dec 2026 calf-raise standing reference (attempt 3) phone check: ?camcr=1 on, ?camcr=0 off.
  consume("camcr", v => setSwitchOverride("calfStandingReference", v === "1"));
  // 28 Dec 2026 re-acquired standing reference: ?camrr=1 on, ?camrr=0 off.
  consume("camrr", v => setSwitchOverride("reacquiredReference", v === "1"));
  // 28 Dec 2026 D-FORM-2: ?camsu=1 on, ?camsu=0 off.
  consume("camsu", v => setSwitchOverride("sideModeUnassessed", v === "1"));
  // 28 Dec 2026 H13 left/right restore: ?camlr=1 on, ?camlr=0 off.
  consume("camlr", v => setSwitchOverride("limbSwapRestore", v === "1"));
  // 29 Dec 2026 whole-rep identity check: ?camwr=1 on, ?camwr=0 off.
  consume("camwr", v => setSwitchOverride("wholeRepIdentity", v === "1"));
  consume("camlu", v => setSwitchOverride("lungeAnyView", v === "1"));
  consume("cammo", v => setSwitchOverride("marchOneLeg", v === "1"));
  consume("camrm", v => setSwitchOverride("rightMovement", v === "1"));
  consume("camei", v => setSwitchOverride("exerciseIdentity", v === "1"));
  // 30 Dec 2026 Sprint 2 identity anchor (candidate A, attempt 2): ?camia=1 on, ?camia=0 off.
  consume("camia", v => setSwitchOverride("identityAnchor", v === "1"));
  // 31 Dec 2026 Sprint 3 Day 4 measurement episodes (report data only): ?camme=1 on, ?camme=0 off.
  consume("camme", v => setSwitchOverride("measurementEpisodes", v === "1"));
  // 25 Dec 2026 jitter trial: ?cam1p=1 runs the model for one person (the original app's setting); ?cam1p=0 back.
  consume("cam1p", v => setSwitchOverride("twoPersonDetection", v !== "1"));
  consume("camworker", v => {
    try {
      if (v === "1") localStorage.setItem("kynex-pose-worker", "on");
      else localStorage.removeItem("kynex-pose-worker");
    } catch { /* device storage unavailable */ }
  });
  return url.href === href ? null : url.href;
}
