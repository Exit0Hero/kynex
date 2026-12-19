import { getVideoExercise } from "@kynex/motion";

/**
 * Exercise videos (Fola voice-over, English and Hindi). Files: public/exercise-videos/<id>.mp4 (English) and
 * <id>-hi.mp4 (Hindi); pictures art/ex/<id>.jpg.
 * - The 15 exercises shown by video (11 Dec 2026): no camera, the patient counts by tapping.
 * - The ten starter exercises (added 15 Dec 2026): camera counting stays on; the video is the "how to do it",
 *   played when the patient taps the small picture on the camera screen, and on the exercise page.
 * Drafts for internal testing: no physio has reviewed the videos, and nobody has read the Hindi wording.
 */
export const STARTER_VIDEOS = [
  "squat",
  "shoulder-flexion",
  "shoulder-abduction",
  "sit-to-stand",
  "calf-raise",
  "shoulder-shrug",
  "glute-bridge",
  "side-bend",
  "single-leg-stance",
  "forward-lunge",
] as const;

const STARTERS = new Set<string>(STARTER_VIDEOS);

/** Whether this exercise has its own video (and picture). */
export function hasVideo(slug: string): boolean {
  return STARTERS.has(slug) || !!getVideoExercise(slug);
}

/** The video to play: the Hindi one when the app's language is Hindi. Every video has a Hindi version. */
export function videoSrc(slug: string, lang: "en" | "hi"): string {
  return `/exercise-videos/${slug}${lang === "hi" ? "-hi" : ""}.mp4`;
}
