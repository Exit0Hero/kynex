/**
 * Movement Lab V2 (Phase 6): compact per-frame storage and drawing of the extended anatomy graph. A recording frame
 * keeps only the AVAILABLE observations: [schema index, x, y, source code, confidence, age ms], so a 130-identifier
 * schema costs nothing for points that were not seen. Kind (detected / derived / estimated) comes from the schema,
 * never from the drawing. Phase 5 recordings have no `x` and stay valid.
 */
import { extended } from "@kynex/motion-experimental";

/** Schema identifiers in a fixed order; recordings store this list so they stay readable if the schema grows. */
export const SCHEMA_IDS: readonly string[] = extended.SCHEMA.map((d) => d.id);
export const SOURCE_CODES = ["mp-pose", "mp-hand", "mp-face", "derived", "estimated"] as const;
export type SourceCode = (typeof SOURCE_CODES)[number];
export type RegionClass = "body" | "hand" | "face" | "foot" | "derived" | "estimated";
export const REGION_CLASSES: RegionClass[] = ["body", "hand", "face", "foot", "derived", "estimated"];
export const REGION_LABEL: Record<RegionClass, string> = { body: "Body", hand: "Hands", face: "Face", foot: "Feet", derived: "Derived points", estimated: "Estimated points" };

/** Extended observations of one frame (absent on Phase 5 frames). */
export interface ExtFrame {
  /** Tracking mode. */
  m: extended.TrackingMode;
  /** Flattened available points: [schemaIndex, x, y, sourceCode, confidence, ageMs] x n. */
  pts: number[];
  /** Pose-world estimates of derived / estimated points that have one: [schemaIndex, x, y, z] x n. */
  w: number[];
  /** Live counts: detected, derived, estimated, beyond the pose model. */
  c: [number, number, number, number];
  /** Hand attachments this frame: side + method + handedness agreement (null when unknown). */
  h: { s: "left" | "right" | null; m: string; a: boolean | null }[];
  /** Face attached? */
  f: boolean | null;
}
export interface DecodedPoint { id: string; index: number; x: number; y: number; source: SourceCode; conf: number; ageMs: number; kind: extended.Kind; region: RegionClass }

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
export function regionClassOf(def: extended.PointDef, source?: SourceCode | null): RegionClass {
  if (def.kind === "derived") return "derived";
  if (def.kind === "estimated") return "estimated";
  if (def.id.startsWith("hand.") || source === "mp-hand") return "hand";
  if (def.id.startsWith("face.") || source === "mp-face") return "face";
  if (def.region === "foot" || def.region === "heel" || def.region === "ankle") return "foot";
  return "body";
}

export function encodeExtended(s: extended.GraphSnapshot, mode: extended.TrackingMode): ExtFrame {
  const pts: number[] = [], w: number[] = [];
  SCHEMA_IDS.forEach((id, i) => {
    const o = s.points.get(id);
    if (!o?.available || o.x === null || o.y === null) return;
    const code = SOURCE_CODES.indexOf((o.source ?? "derived") as SourceCode);
    pts.push(i, r4(o.x), r4(o.y), code, Math.round((o.confidence ?? 0) * 100) / 100, Math.max(0, Math.round(s.t - (o.t ?? s.t))));
    if (o.kind !== "detected" && o.world) w.push(i, r4(o.world.x), r4(o.world.y), r4(o.world.z));
  });
  return { m: mode, pts, w, c: [s.counts.detected, s.counts.derived, s.counts.estimated, s.counts.beyondPose], h: s.hands.map((a) => ({ s: a.side, m: a.method, a: a.handednessAgrees })), f: s.face ? s.face.attached : null };
}

/** Decode with the id list stored in the recording (falls back to the current schema). */
export function decodeExtended(x: ExtFrame | undefined, ids: readonly string[] = SCHEMA_IDS): DecodedPoint[] {
  if (!x) return [];
  const out: DecodedPoint[] = [];
  for (let k = 0; k + 5 < x.pts.length; k += 6) {
    const index = x.pts[k]!, id = ids[index] ?? "";
    const def = id ? extended.SCHEMA_BY_ID.get(id) : undefined;
    if (!def) continue; // identifier unknown to this build: skipped, never guessed
    const source = SOURCE_CODES[x.pts[k + 3]!] ?? "derived";
    out.push({ id, index, x: x.pts[k + 1]!, y: x.pts[k + 2]!, source, conf: x.pts[k + 4]!, ageMs: x.pts[k + 5]!, kind: def.kind, region: regionClassOf(def, source) });
  }
  return out;
}

/** Minimal 2D context surface used for drawing (lets tests record calls without a DOM canvas). */
export interface Ctx2D {
  save(): void; restore(): void; beginPath(): void; closePath(): void; moveTo(x: number, y: number): void; lineTo(x: number, y: number): void; stroke(): void; fill(): void;
  arc(x: number, y: number, r: number, a0: number, a1: number): void; setLineDash(d: number[]): void;
  strokeStyle: string | CanvasGradient | CanvasPattern; fillStyle: string | CanvasGradient | CanvasPattern; lineWidth: number; globalAlpha: number;
}
export const SOURCE_COLOR: Record<SourceCode, string> = { "mp-pose": "#33c48d", "mp-hand": "#4ea1ff", "mp-face": "#c084fc", derived: "#f59e0b", estimated: "#f472b6" };

/**
 * Draws extended points over the video: detected = filled dot coloured by model; derived = hollow ring; estimated =
 * dashed hollow diamond. Hand bones (schema parent edges between two available hand points) as thin lines. Only
 * regions in `show` are drawn; nothing is drawn for unavailable points.
 */
export function drawExtended(ctx: Ctx2D, pts: readonly DecodedPoint[], geom: { ox: number; oy: number; dw: number; dh: number; mirror: boolean; dpr: number }, show: ReadonlySet<RegionClass>): number {
  const P = (p: DecodedPoint) => ({ x: geom.ox + (geom.mirror ? 1 - p.x : p.x) * geom.dw, y: geom.oy + p.y * geom.dh });
  const byId = new Map(pts.map((p) => [p.id, p]));
  // P7.10: sizes follow the drawn video box.
  const d = geom.dpr * Math.max(0.6, Math.min(1.6, Math.min(geom.dw, geom.dh) / (420 * geom.dpr)));
  let drawn = 0;
  ctx.save();
  // Hand bones.
  ctx.lineWidth = 1.6 * d; ctx.strokeStyle = SOURCE_COLOR["mp-hand"];
  for (const p of pts) {
    if (p.region !== "hand" || !show.has("hand")) continue;
    const parent = extended.SCHEMA_BY_ID.get(p.id)?.parent;
    const q = parent ? byId.get(parent) : undefined;
    if (!q || (q.region !== "hand" && q.id !== `body.${p.id.split(".")[1]!.split("_")[0]}_wrist`)) continue;
    const a = P(p), b = P(q);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (const p of pts) {
    if (!show.has(p.region)) continue;
    const { x, y } = P(p);
    drawn++;
    if (p.kind === "detected") {
      ctx.fillStyle = SOURCE_COLOR[p.source]; ctx.globalAlpha = p.ageMs > 150 ? 0.55 : 1;
      ctx.beginPath(); ctx.arc(x, y, (p.region === "hand" || p.region === "face" ? 2.2 : 3.2) * d, 0, Math.PI * 2); ctx.fill();
      // A thin dark outline keeps detected points visible on light skin and backgrounds.
      ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = 0.8 * d; ctx.setLineDash([]); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (p.kind === "derived") {
      ctx.strokeStyle = SOURCE_COLOR.derived; ctx.lineWidth = 1.8 * d; ctx.setLineDash([]);
      ctx.beginPath(); ctx.arc(x, y, 4.5 * d, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.strokeStyle = SOURCE_COLOR.estimated; ctx.lineWidth = 1.6 * d; ctx.setLineDash([3 * d, 2 * d]);
      const r = 5 * d; ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  ctx.restore();
  return drawn;
}

/** Object-contain geometry of a video box in a canvas (shared with drawOverlay). */
export function containGeom(w: number, h: number, vw: number, vh: number) {
  const s = Math.min(w / vw, h / vh), dw = vw * s, dh = vh * s;
  return { ox: (w - dw) / 2, oy: (h - dh) / 2, dw, dh };
}
