import { getVideoExercise } from "@kynex/motion";
import { bodyArt } from "./progress.ts";

/**
 * Exercise pictures for the cards (next look). The 15 exercises shown by video each have their own picture
 * (art/ex/<id>.jpg). Of the camera exercises only the squat has one; the rest show the soft body figure for
 * their area until a matching picture exists. Add a line here when one does.
 */
const PICTURES: Record<string, { src: string; position: string }> = {
  squat: { src: "/art/next/squats-on-foam-pad.jpg", position: "56% 50%" },
};

export function exercisePicture(slug: string, region: string): { src: string; photo: boolean; position?: string } {
  if (getVideoExercise(slug)) return { src: `/art/ex/${slug}.jpg`, photo: true };
  const p = PICTURES[slug];
  return p ? { src: p.src, photo: true, position: p.position } : { src: bodyArt(region), photo: false };
}

/** The picture on Home's "Today's session" card: the team's own start picture, a stand-in until the final ones. */
export const HOME_PICTURE = "/art/next/home-todays-session.jpg";
