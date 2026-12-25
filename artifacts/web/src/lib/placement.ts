import type { ExerciseDefinition } from "@kynex/motion";
import type { Framing } from "@kynex/motion-experimental";

/**
 * FIX-01 (camera remediation): where to put the phone for each exercise, from its starting position, camera view and what
 * must be in frame. Reported problem: "the phone placed on a table did not work". A table-height phone in portrait,
 * 2-3 m away, does not see the feet of a standing adult with typical phone lenses (~65-75 deg vertical field of view):
 * standing full-body exercises need the phone LOW (floor, leaning against something, or a low stand) so the picture
 * covers head to feet, and lying / kneeling exercises need it on the floor in landscape. Upper-body and seated exercises
 * work at table or chair height. Distances are practical ranges for typical phone lenses, not measurements.
 */
export type Mount = "floor" | "low" | "table";
export type Orientation = "portrait" | "landscape";

export interface Placement {
  /** Where the phone goes. "floor" = on the floor leaning back slightly; "low" = floor to knee height; "table" = table / chair seat. */
  mount: Mount;
  /** Also acceptable: a stable, higher support (e.g. a table for seated exercises). */
  alternatives: Mount[];
  heightCm: [number, number];
  distanceM: [number, number];
  orientation: Orientation;
  /** Which way the person faces the phone. */
  facing: "front" | "side";
  /** Body regions that must stay in the picture. */
  regions: "head-to-feet" | "head-to-hips" | "head-to-knees" | "head-and-shoulders";
  /**
   * Phone pitch the level check accepts (degrees; + = screen tilted back / camera looking up). A phone on the floor
   * leans back against something; a phone on a table stands upright.
   */
  pitchDeg: [number, number];
}

export function placementFor(def: Pick<ExerciseDefinition, "position" | "view">, framing: Framing): Placement {
  const facing = def.view === "side" ? "side" : "front";
  if (def.position === "supine" || def.position === "prone" || def.position === "quadruped") {
    return { mount: "floor", alternatives: ["low"], heightCm: [0, 30], distanceM: [2, 3], orientation: "landscape", facing, regions: "head-to-feet", pitchDeg: [-5, 25] };
  }
  // Head-and-shoulders framing (neck rotation and side bend, test accounts, 23 Dec 2026): a closer phone at table height.
  if (framing === "head") {
    return { mount: "table", alternatives: ["low"], heightCm: [60, 110], distanceM: [0.6, 1.2], orientation: "portrait", facing, regions: "head-and-shoulders", pitchDeg: [-8, 15] };
  }
  if (def.position === "seated") {
    return framing === "upper"
      ? { mount: "table", alternatives: ["low"], heightCm: [60, 110], distanceM: [1, 1.8], orientation: "portrait", facing, regions: "head-to-hips", pitchDeg: [-8, 15] }
      : { mount: "low", alternatives: ["table", "floor"], heightCm: [20, 70], distanceM: [1.8, 2.5], orientation: "portrait", facing, regions: "head-to-feet", pitchDeg: [-5, 20] };
  }
  // Standing.
  return framing === "upper"
    ? { mount: "table", alternatives: ["low"], heightCm: [70, 120], distanceM: [1.5, 2.2], orientation: "portrait", facing, regions: "head-to-hips", pitchDeg: [-8, 15] }
    : { mount: "floor", alternatives: ["low"], heightCm: [0, 50], distanceM: [2.2, 3], orientation: "portrait", facing, regions: "head-to-feet", pitchDeg: [-5, 25] };
}

type L = { en: string; hi: string };
const MOUNT: Record<Mount, L> = {
  floor: { en: "Phone on the floor, leaning back a little", hi: "फ़ोन ज़मीन पर, थोड़ा पीछे झुका हुआ" },
  low: { en: "Phone low: floor to knee height", hi: "फ़ोन नीचे: ज़मीन से घुटने की ऊँचाई तक" },
  table: { en: "Phone on a table, standing upright", hi: "फ़ोन मेज़ पर, सीधा खड़ा" },
};
const REGIONS: Record<Placement["regions"], L> = {
  "head-to-feet": { en: "Head to feet in view", hi: "सिर से पैर तक दिखें" },
  "head-to-hips": { en: "Head to hips in view", hi: "सिर से कमर तक दिखें" },
  "head-to-knees": { en: "Head to knees in view", hi: "सिर से घुटनों तक दिखें" },
  "head-and-shoulders": { en: "Head and shoulders in view", hi: "सिर और कंधे दिखें" },
};

/** Short lines for the setup cards (one line each; details are behind "More"). */
export function placementLines(p: Placement, lang: "en" | "hi") {
  const [d0, d1] = p.distanceM;
  return {
    mount: MOUNT[p.mount][lang],
    distance: lang === "en" ? `${d0}–${d1} m away` : `${d0}–${d1} मीटर दूर`,
    orientation: p.orientation === "portrait" ? (lang === "en" ? "Upright (portrait)" : "सीधा (पोर्ट्रेट)") : lang === "en" ? "Sideways (landscape)" : "आड़ा (लैंडस्केप)",
    facing: p.facing === "side" ? (lang === "en" ? "Stand side-on to the phone" : "फ़ोन की ओर बगल से") : lang === "en" ? "Face the phone" : "फ़ोन की ओर मुँह",
    regions: REGIONS[p.regions][lang],
    alternatives: p.alternatives.map((m) => MOUNT[m][lang]),
  };
}
