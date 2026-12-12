/**
 * FIX-03 (camera remediation): phone level, redesigned. Pure functions and a state machine; the React hook is in
 * useLevel (lib/use-level.ts).
 *
 * Root causes in the previous check (lib/tilt.ts, kept for reference):
 * - pitch and roll were reported as absolute values, so the person could not be told WHICH way to tilt;
 * - roll was folded modulo 90 deg ("nearest upright edge"), so a phone turned 80 deg read as 10 deg from upright and
 *   a phone at 45 deg flipped between portrait and landscape readings;
 * - the screen's rotation (portrait / landscape, screen.orientation.angle) was not applied, and iOS Safari reports
 *   accelerationIncludingGravity with the opposite sign to Android Chrome (harmless only because signs were dropped);
 * - one threshold (10 deg) with no dwell: readings near it flickered; "Phone is upright" was spoken on first touch;
 * - the intended camera pitch (a floor phone leaning back, camera looking up) counted as "not upright".
 *
 * Here: gravity is mapped into SCREEN coordinates (x right, y up, z out of the screen) for the current screen rotation
 * and platform; roll (signed) and pitch (signed) are separate; pitch is judged against the exercise's accepted range
 * (placement.ts), roll against level; alignment needs a stable dwell and leaves only past a wider band (hysteresis);
 * the confirmation fires once per alignment.
 */

export type Platform = "ios" | "android" | "other";

export interface Gravity {
  x: number;
  y: number;
  z: number;
}

export function platformOf(ua: string, maxTouchPoints = 0): Platform {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)) return "ios";
  if (/Android/.test(ua)) return "android";
  return "other";
}

/**
 * Device-frame "up" (the reaction to gravity, as Android reports accelerationIncludingGravity at rest) mapped to the
 * screen frame for a screen rotated by `angle` degrees (screen.orientation.angle: 0, 90, 180, 270).
 */
export function screenUp(a: Gravity, angle: number, platform: Platform): Gravity {
  const s = platform === "ios" ? -1 : 1;
  const x = a.x * s, y = a.y * s, z = a.z * s;
  const r = (((angle % 360) + 360) % 360) * (Math.PI / 180);
  const c = Math.round(Math.cos(r)), n = Math.round(Math.sin(r));
  return { x: x * c - y * n, y: y * c + x * n, z };
}

export interface LevelReading {
  /** Signed sideways tilt of the screen, degrees. + = the top of the screen leans LEFT (turn it clockwise / right). */
  roll: number;
  /** Signed forward/back tilt, degrees. + = screen tilted back (camera looks up), - = tilted forward (looks down). */
  pitch: number;
  /** The phone lies (nearly) flat: roll is meaningless. */
  flat: boolean;
}

export function readingOf(up: Gravity): LevelReading | null {
  const n = Math.hypot(up.x, up.y, up.z);
  if (!(n > 3)) return null; // no real reading
  const inPlane = Math.hypot(up.x, up.y);
  const pitch = (Math.atan2(up.z, inPlane) * 180) / Math.PI;
  const roll = (Math.atan2(up.x, up.y) * 180) / Math.PI;
  return { roll, pitch, flat: Math.abs(pitch) > 60 };
}

export interface LevelTarget {
  pitchDeg: [number, number];
  /** |roll| within this counts as level (enter); the wider `rollExitDeg` is needed to leave (hysteresis). */
  rollDeg: number;
  rollExitDeg: number;
  /** Extra pitch margin needed to leave the accepted range once aligned. */
  pitchExitDeg: number;
  /** Stable time inside the band before "aligned". */
  dwellMs: number;
  /** Time outside the exit band before alignment is lost. */
  loseMs: number;
}

export const DEFAULT_TARGET: Omit<LevelTarget, "pitchDeg"> = { rollDeg: 4, rollExitDeg: 8, pitchExitDeg: 5, dwellMs: 700, loseMs: 900 };

export type LevelState = "waiting" | "no-sensor" | "adjusting" | "aligned";
export type LevelHint = "tilt-right" | "tilt-left" | "tilt-back" | "tilt-forward" | "stand-up" | null;

export interface LevelStatus {
  state: LevelState;
  /** The single most useful correction, or null when aligned / unknown. */
  hint: LevelHint;
  reading: LevelReading | null;
  /** Bubble position for the spirit level, -1..1 (x = roll, y = pitch relative to the middle of the accepted range). */
  bubble: { x: number; y: number };
}

/**
 * Alignment with low-pass filtering, dwell and hysteresis. `confirmed` is true on exactly the update where alignment is
 * reached (the caller plays one sound and one vibration); a later re-alignment confirms again only after alignment was
 * really lost (loseMs outside the exit band). Moving during the exercise is reported by `moved()`, which only fires
 * for sustained large changes, so a knock does not interrupt the set.
 */
export class LevelGate {
  private g: Gravity | null = null;
  private lastT: number | null = null;
  private aligned = false;
  private inSince: number | null = null;
  private outSince: number | null = null;
  private firstEventAt: number | null = null;
  private readonly startedAt: number;
  private target: LevelTarget;
  private readonly tauMs: number;
  private readonly noSensorMs: number;
  constructor(target: LevelTarget, now: number, tauMs = 200, noSensorMs = 1500) {
    this.target = target;
    this.startedAt = now;
    this.tauMs = tauMs;
    this.noSensorMs = noSensorMs;
  }

  setTarget(t: LevelTarget) {
    this.target = t;
  }

  /** Feed a raw device reading (accelerationIncludingGravity) already mapped to the screen frame. */
  update(up: Gravity, now: number): { status: LevelStatus; confirmed: boolean } {
    this.firstEventAt ??= now;
    const dt = this.lastT === null ? 1000 : Math.max(0, now - this.lastT);
    this.lastT = now;
    const a = 1 - Math.exp(-dt / this.tauMs);
    this.g = this.g ? { x: this.g.x + a * (up.x - this.g.x), y: this.g.y + a * (up.y - this.g.y), z: this.g.z + a * (up.z - this.g.z) } : { ...up };
    const r = readingOf(this.g);
    const T = this.target;
    let confirmed = false;
    if (!r || r.flat) {
      this.inSince = null;
      if (this.aligned) { this.outSince ??= now; if (now - this.outSince >= T.loseMs) this.aligned = false; }
      return { status: { state: this.aligned ? "aligned" : "adjusting", hint: r?.flat ? "stand-up" : null, reading: r, bubble: { x: 0, y: r && r.pitch > 0 ? 1 : -1 } }, confirmed };
    }
    const [p0, p1] = T.pitchDeg;
    const inside = Math.abs(r.roll) <= T.rollDeg && r.pitch >= p0 && r.pitch <= p1;
    const withinExit = Math.abs(r.roll) <= T.rollExitDeg && r.pitch >= p0 - T.pitchExitDeg && r.pitch <= p1 + T.pitchExitDeg;
    if (!this.aligned) {
      if (inside) {
        this.inSince ??= now;
        if (now - this.inSince >= T.dwellMs) { this.aligned = true; this.outSince = null; confirmed = true; }
      } else this.inSince = null;
    } else if (withinExit) this.outSince = null;
    else {
      this.outSince ??= now;
      if (now - this.outSince >= T.loseMs) { this.aligned = false; this.inSince = null; }
    }
    return { status: { state: this.aligned ? "aligned" : "adjusting", hint: this.aligned ? null : hintOf(r, T), reading: r, bubble: bubbleOf(r, T) }, confirmed };
  }

  /** Call periodically when no reading arrives: after `noSensorMs` without any, the sensor is treated as absent. */
  idle(now: number): LevelStatus | null {
    if (this.firstEventAt === null && now - this.startedAt >= this.noSensorMs) return { state: "no-sensor", hint: null, reading: null, bubble: { x: 0, y: 0 } };
    return null;
  }

  get isAligned() {
    return this.aligned;
  }
}

function hintOf(r: LevelReading, T: LevelTarget): LevelHint {
  const [p0, p1] = T.pitchDeg;
  const pitchOff = r.pitch < p0 ? r.pitch - p0 : r.pitch > p1 ? r.pitch - p1 : 0;
  const rollOff = Math.abs(r.roll) > T.rollDeg ? r.roll : 0;
  if (!pitchOff && !rollOff) return null;
  // The larger correction first (roll weighted: a sideways lean is the more visible problem).
  if (Math.abs(rollOff) * 1.2 >= Math.abs(pitchOff)) return rollOff > 0 ? "tilt-right" : "tilt-left";
  return pitchOff < 0 ? "tilt-back" : "tilt-forward";
}

function bubbleOf(r: LevelReading, T: LevelTarget): { x: number; y: number } {
  const [p0, p1] = T.pitchDeg;
  const mid = (p0 + p1) / 2, half = Math.max(5, (p1 - p0) / 2);
  const clamp = (v: number) => Math.max(-1, Math.min(1, v));
  // The bubble moves away from the low side, like a real spirit level: roll > 0 (top leans left) puts it right.
  return { x: clamp(r.roll / 20), y: clamp(-(r.pitch - mid) / (half * 3)) };
}

/**
 * During the exercise: has the phone moved enough to matter (sustained over `holdMs`)? Small knocks and the camera's
 * own wobble are ignored, so the set is not interrupted repeatedly (acceptance: no repeated unnecessary interruption).
 */
export class MoveWatch {
  private ref: LevelReading | null = null;
  private since: number | null = null;
  private moved = false;
  private readonly limitDeg: number;
  private readonly holdMs: number;
  constructor(limitDeg = 20, holdMs = 1500) {
    this.limitDeg = limitDeg;
    this.holdMs = holdMs;
  }
  reset(ref: LevelReading | null) {
    this.ref = ref;
    this.since = null;
    this.moved = false;
  }
  /** Returns "moved" once when the phone has turned > limit for holdMs, "settled" once when back within limit/2. */
  update(r: LevelReading | null, now: number): "moved" | "settled" | null {
    if (!r || !this.ref) return null;
    const d = Math.max(Math.abs(r.roll - this.ref.roll), Math.abs(r.pitch - this.ref.pitch));
    if (!this.moved) {
      if (d > this.limitDeg) { this.since ??= now; if (now - this.since >= this.holdMs) { this.moved = true; return "moved"; } }
      else this.since = null;
      return null;
    }
    if (d <= this.limitDeg / 2) { this.moved = false; this.since = null; return "settled"; }
    return null;
  }
}
