/**
 * Sprint 3 Day 6 (criteria bench/results/2026-12-31-sprint3-day6/CRITERIA.md, row S3-10): the measurement series, the
 * per-frame values of the exercise metric for graphs and frame-by-frame review, in the binary format proposed in
 * docs/architecture/DATA-SCHEMAS-AND-API.md section 4. Engine side only: nothing here is stored or sent yet.
 *
 * Layout (little-endian): a 10-byte header ("KXS1", format version u8, channel count u8, frame count u32), then per
 * frame: uint32 t (ms from the exercise's measurement start), then per channel int16 value x10 (0.1 unit; -32768 = not
 * measured), uint8 confidence (0-255), uint8 flags. Missing is not zero: a value that was not measured is stored as the
 * marker and decodes to null. Nothing is ever interpolated: the "interpolated" flag must stay 0 and is refused.
 */
import type { Side } from "../landmarks.ts";
import { CLEARLY_SEEN, type MeasureSample } from "./episodes.ts";

export const SERIES_MAGIC = "KXS1";
export const SERIES_VERSION = 1;
export const SERIES_HEADER_BYTES = 10;
export const NOT_MEASURED = -32768;
/** Largest magnitude an int16 x10 can hold without touching the not-measured marker. */
export const SERIES_MAX_ABS = 3276.7;

export const SERIES_FLAG = { identityDoubt: 1, occluded: 2, interpolated: 4, lowVisibility: 8 } as const;

export interface SeriesChannel { name: string; side: Side | null; unit: "deg" | "cm" | "s" | "deg/s" | "ratio" }

export interface SeriesFrame {
  /** ms from the exercise's measurement start (whole ms; rounded on encoding). */
  t: number;
  /** One per channel; null = not measured. */
  values: (number | null)[];
  /** One per channel, 0-1. */
  confidence: number[];
  /** One per channel, SERIES_FLAG bits. */
  flags: number[];
}

export interface EncodedSeries { channels: SeriesChannel[]; frames: number; data: Uint8Array }

const frameBytes = (channels: number) => 4 + channels * 4;

export function encodeSeries(channels: readonly SeriesChannel[], frames: readonly SeriesFrame[]): EncodedSeries {
  const nc = channels.length;
  if (nc < 1 || nc > 255) throw new RangeError(`series needs 1-255 channels, got ${nc}`);
  const buf = new ArrayBuffer(SERIES_HEADER_BYTES + frames.length * frameBytes(nc));
  const dv = new DataView(buf);
  for (let i = 0; i < 4; i++) dv.setUint8(i, SERIES_MAGIC.charCodeAt(i));
  dv.setUint8(4, SERIES_VERSION);
  dv.setUint8(5, nc);
  dv.setUint32(6, frames.length, true);
  let o = SERIES_HEADER_BYTES, lastT = -1;
  frames.forEach((f, k) => {
    if (f.values.length !== nc || f.confidence.length !== nc || f.flags.length !== nc) throw new RangeError(`frame ${k}: expected ${nc} values, confidences and flags`);
    const t = Math.round(f.t);
    if (!Number.isFinite(f.t) || t < 0 || t > 0xffffffff) throw new RangeError(`frame ${k}: time ${f.t} ms cannot be stored`);
    if (t < lastT) throw new RangeError(`frame ${k}: time goes backwards (${t} after ${lastT})`);
    lastT = t;
    dv.setUint32(o, t, true); o += 4;
    for (let c = 0; c < nc; c++) {
      const v = f.values[c];
      if (v === null || v === undefined) dv.setInt16(o, NOT_MEASURED, true);
      else {
        if (!Number.isFinite(v) || Math.abs(v) > SERIES_MAX_ABS + 1e-9) throw new RangeError(`frame ${k}, channel ${c}: value ${v} is outside +/-${SERIES_MAX_ABS} (refused, never clipped)`);
        dv.setInt16(o, Math.round(v * 10), true);
      }
      const conf = f.confidence[c]!;
      dv.setUint8(o + 2, Number.isFinite(conf) ? Math.round(Math.min(1, Math.max(0, conf)) * 255) : 0);
      const fl = f.flags[c]!;
      if (fl & SERIES_FLAG.interpolated) throw new RangeError(`frame ${k}, channel ${c}: the interpolated flag must never be set`);
      if (fl < 0 || fl > 255 || !Number.isInteger(fl)) throw new RangeError(`frame ${k}, channel ${c}: flags ${fl} invalid`);
      dv.setUint8(o + 3, fl);
      o += 4;
    }
  });
  return { channels: channels.map((c) => ({ ...c })), frames: frames.length, data: new Uint8Array(buf) };
}

export function decodeSeries(s: EncodedSeries): SeriesFrame[] {
  const d = s.data, dv = new DataView(d.buffer, d.byteOffset, d.byteLength);
  if (d.byteLength < SERIES_HEADER_BYTES) throw new RangeError("series shorter than its header");
  const magic = String.fromCharCode(d[0]!, d[1]!, d[2]!, d[3]!);
  if (magic !== SERIES_MAGIC) throw new RangeError(`not a measurement series (${magic})`);
  if (d[4] !== SERIES_VERSION) throw new RangeError(`unknown series version ${d[4]}`);
  const nc = d[5]!, n = dv.getUint32(6, true);
  if (nc !== s.channels.length) throw new RangeError(`header says ${nc} channels, metadata has ${s.channels.length}`);
  if (n !== s.frames) throw new RangeError(`header says ${n} frames, metadata has ${s.frames}`);
  if (d.byteLength !== SERIES_HEADER_BYTES + n * frameBytes(nc)) throw new RangeError("series length does not match its frame count");
  const out: SeriesFrame[] = [];
  let o = SERIES_HEADER_BYTES;
  for (let k = 0; k < n; k++) {
    const t = dv.getUint32(o, true); o += 4;
    const values: (number | null)[] = [], confidence: number[] = [], flags: number[] = [];
    for (let c = 0; c < nc; c++) {
      const raw = dv.getInt16(o, true);
      values.push(raw === NOT_MEASURED ? null : raw / 10);
      confidence.push(d[o + 2]! / 255);
      const fl = d[o + 3]!;
      if (fl & SERIES_FLAG.interpolated) throw new RangeError(`frame ${k}, channel ${c}: carries the interpolated flag (refused)`);
      flags.push(fl);
      o += 4;
    }
    out.push({ t, values, confidence, flags });
  }
  return out;
}

/**
 * Builds a series from the tracker's measurement-stream samples (TrackerOptions.onMeasureSample), one channel per tracked
 * side, one frame per frame time. Read only: it never changes what the tracker measures.
 */
export class SeriesRecorder {
  private readonly frames: SeriesFrame[] = [];
  private readonly index = new Map<Side, number>();
  readonly channels: readonly SeriesChannel[];
  private readonly t0: number;
  constructor(channels: readonly SeriesChannel[], t0: number) {
    this.channels = channels.map((c) => ({ ...c }));
    this.t0 = t0;
    channels.forEach((c, i) => this.index.set(c.side ?? "left", i));
  }

  push(side: Side, s: MeasureSample): void {
    const c = this.index.get(side);
    if (c === undefined) return;
    const t = Math.round(s.t - this.t0);
    let f = this.frames[this.frames.length - 1];
    if (!f || f.t !== t) {
      const nc = this.channels.length;
      f = { t, values: Array(nc).fill(null), confidence: Array(nc).fill(0), flags: Array(nc).fill(0) };
      this.frames.push(f);
    }
    f.values[c] = s.reason ? null : s.v;
    f.confidence[c] = s.confidence;
    let fl = 0;
    if (s.reason === "identity-doubt") fl |= SERIES_FLAG.identityDoubt;
    if (s.reason === "not-visible") fl |= SERIES_FLAG.occluded;
    if ((s.minVis ?? 1) < CLEARLY_SEEN) fl |= SERIES_FLAG.lowVisibility;
    f.flags[c] = fl;
  }

  /** Frames so far, before encoding (copies). */
  list(): SeriesFrame[] { return this.frames.map((f) => ({ t: f.t, values: [...f.values], confidence: [...f.confidence], flags: [...f.flags] })); }

  encode(): EncodedSeries { return encodeSeries(this.channels, this.frames); }
}
