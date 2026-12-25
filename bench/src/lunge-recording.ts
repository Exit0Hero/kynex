import { unpackDiagFrame } from "../../lib/motion-experimental/src/replay.ts";
import { observeLungeGeometry, standingLungeReference, type FacingDirection } from "./lunge-geometry.ts";
import type { PoseFrame } from "../../lib/motion-experimental/src/types.ts";

type Packed = { format: "kynex-diag-pf/1"; frames: number[][]; extra?: Record<string, number[][]> };
type Annotations = { fixedUprightSideOnCamera: true; standingFrame: number; samples: { frame: number; facing: FacingDirection }[] };
const packedLength = 2 + 33 * 5 + 33 * 4;

function parseRecording(value: unknown): Packed {
  const j = value as Packed;
  if (!j || j.format !== "kynex-diag-pf/1" || !Array.isArray(j.frames) ||
      j.frames.some((a) => !Array.isArray(a) || (a.length !== 1 && a.length !== packedLength) ||
        a.some(v => !Number.isFinite(v))) ||
      j.frames.some((a, i) => i > 0 && a[0]! <= j.frames[i - 1]![0]!)) {
    throw Error("Invalid packed landmark recording");
  }
  if (j.extra !== undefined && (!j.extra || typeof j.extra !== "object" || Array.isArray(j.extra) ||
      Object.entries(j.extra).some(([k, frames]) => !/^\d+$/.test(k) || Number(k) >= j.frames.length ||
        !Array.isArray(frames) || frames.some(a => !Array.isArray(a) || a.length !== packedLength || a.some(v => !Number.isFinite(v)))))) {
    throw Error("Invalid extra-person data");
  }
  return j;
}

export function measureLungeRecording(recording: unknown, annotations: unknown) {
  const j = parseRecording(recording), a = annotations as Annotations;
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < j.frames.length;
  if (!a || a.fixedUprightSideOnCamera !== true || !inRange(a.standingFrame) ||
      !Array.isArray(a.samples) || !a.samples.length ||
      a.samples.some(s => !s || !inRange(s.frame) || s.frame === a.standingFrame ||
        !["image-left", "image-right"].includes(s.facing)) ||
      new Set(a.samples.map(s => s.frame)).size !== a.samples.length) {
    throw Error("Expected fixed upright side-on camera, independent standing frame and unique annotated sample frames");
  }
  const frame = (i: number): PoseFrame | null =>
    j.frames[i]!.length === packedLength && !(j.extra?.[i]?.length) ? unpackDiagFrame(j.frames[i]!) : null;
  const stand = frame(a.standingFrame);
  const reference = stand ? standingLungeReference(stand) : null;
  return {
    evidence: "LANDMARK_GEOMETRY_NO_REFERENCE — projected landmarks, not calibrated clinical measurements",
    referenceAvailable: reference !== null,
    standingFrame: a.standingFrame,
    observations: a.samples.map(s => {
      const f = frame(s.frame);
      const result = f ? observeLungeGeometry(f, reference, s.facing) : {
        ankleSeparationLegLengths: null, lead: null, rear: null, rearKneeAboveToeLegLengths: null,
        unavailable: [j.extra?.[s.frame]?.length ? "multiple-people" : "no-pose"],
      };
      return { frame: s.frame, tMs: j.frames[s.frame]![0], facing: s.facing, ...result };
    }),
  };
}
