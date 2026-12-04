import { useEffect, useRef, useState } from "react";

/**
 * Phone level check: reads gravity from the motion sensor to tell whether the phone stands
 * upright (screen vertical, not leaning to a side), in portrait or landscape. Laptops and most
 * desktops have no sensor: then `supported` turns false and the check is skipped.
 */

/** Within this many degrees of upright counts as upright. */
export const UPRIGHT_DEG = 10;
/** Once set up, the phone has "moved" only beyond this, so small knocks don't pause the session. */
export const MOVED_DEG = 20;

export interface Tilt {
  /** null while still finding out (the first second or so). */
  supported: boolean | null;
  /** Degrees the screen leans forward or back from vertical. */
  pitch: number;
  /** Degrees the phone leans to one side, from the nearest edge (portrait or landscape). */
  roll: number;
  /** The larger of the two. */
  off: number;
}

type WithPermission = { requestPermission?: () => Promise<"granted" | "denied"> };

/**
 * iPhones only give motion data after the person allows it, and only when asked inside a tap.
 * Call this from the tap that starts the camera. Elsewhere it does nothing.
 */
export function askMotionPermission(): void {
  const DM = (typeof window !== "undefined" ? window.DeviceMotionEvent : undefined) as unknown as WithPermission | undefined;
  if (DM?.requestPermission) DM.requestPermission().catch(() => {});
}

export function useTilt(enabled = true): Tilt {
  const [tilt, setTilt] = useState<Tilt>({ supported: null, pitch: 0, roll: 0, off: 0 });
  const g = useRef<{ x: number; y: number; z: number } | null>(null);
  const lastUi = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    if (typeof window === "undefined" || !("DeviceMotionEvent" in window)) {
      setTilt((t) => ({ ...t, supported: false }));
      return;
    }
    let got = false;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      const n = Math.hypot(a.x, a.y, a.z);
      if (n < 3) return; // no real reading
      got = true;
      // Smooth a little so the bubble doesn't jitter.
      const p = g.current;
      g.current = p ? { x: p.x * 0.8 + a.x * 0.2, y: p.y * 0.8 + a.y * 0.2, z: p.z * 0.8 + a.z * 0.2 } : { x: a.x, y: a.y, z: a.z };
      const now = performance.now();
      if (now - lastUi.current < 100) return;
      lastUi.current = now;
      const { x, y, z } = g.current;
      const len = Math.hypot(x, y, z);
      const pitch = (Math.asin(Math.max(-1, Math.min(1, z / len))) * 180) / Math.PI;
      // Angle of gravity across the screen; upright portrait or landscape is a multiple of 90.
      const across = (Math.atan2(x, y) * 180) / Math.PI;
      const d = ((across % 90) + 90) % 90;
      const r = Math.min(d, 90 - d);
      setTilt({ supported: true, pitch: Math.abs(pitch), roll: r, off: Math.max(Math.abs(pitch), r) });
    };
    window.addEventListener("devicemotion", onMotion);
    const t = setTimeout(() => {
      if (!got) setTilt((s) => ({ ...s, supported: false }));
    }, 1500);
    return () => {
      window.removeEventListener("devicemotion", onMotion);
      clearTimeout(t);
    };
  }, [enabled]);

  return tilt;
}
