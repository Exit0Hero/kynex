import { useEffect, useRef, useState } from "react";
import { DEFAULT_TARGET, LevelGate, platformOf, screenUp, type LevelStatus, type LevelTarget } from "./level.ts";

/**
 * FIX-03: the phone level as a React hook over LevelGate. Reads devicemotion (accelerationIncludingGravity), maps it to
 * the screen for the current rotation and platform, and reports the status at most 10 times a second. `onAligned` runs
 * once per alignment (sound + vibration). No sensor (laptops, most desktops, iOS without permission) -> "no-sensor"
 * after 1.5 s: the caller offers manual continuation, never a block.
 * For the back camera the camera faces away from the screen, so the accepted pitch range is mirrored.
 */
export function useLevel(enabled: boolean, pitchDeg: [number, number], camera: "user" | "environment", onAligned: () => void): LevelStatus {
  const [status, setStatus] = useState<LevelStatus>({ state: "waiting", hint: null, reading: null, bubble: { x: 0, y: 0 } });
  const cb = useRef(onAligned);
  cb.current = onAligned;
  const range: [number, number] = camera === "user" ? pitchDeg : [-pitchDeg[1], -pitchDeg[0]];
  const key = `${range[0]},${range[1]}`;
  useEffect(() => {
    if (!enabled) return;
    const target: LevelTarget = { ...DEFAULT_TARGET, pitchDeg: range };
    const gate = new LevelGate(target, performance.now());
    if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) {
      setStatus({ state: "no-sensor", hint: null, reading: null, bubble: { x: 0, y: 0 } });
      return;
    }
    const platform = platformOf(navigator.userAgent, navigator.maxTouchPoints ?? 0);
    let lastUi = 0;
    const angle = () => (screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0) as number;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      const now = performance.now();
      const u = gate.update(screenUp({ x: a.x, y: a.y, z: a.z }, angle(), platform), now);
      if (u.confirmed) cb.current();
      if (u.confirmed || now - lastUi >= 100) {
        lastUi = now;
        setStatus(u.status);
      }
    };
    window.addEventListener("devicemotion", onMotion);
    const timer = window.setInterval(() => {
      const s = gate.idle(performance.now());
      if (s) setStatus(s);
    }, 500);
    return () => {
      window.removeEventListener("devicemotion", onMotion);
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, key]);
  return status;
}

/** One short vibration where supported (Android); silently nothing elsewhere. */
export function buzz(ms = 40): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}
