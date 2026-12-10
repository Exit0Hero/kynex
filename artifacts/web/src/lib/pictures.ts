import { bodyArt } from "./progress.ts";

/**
 * Exercise pictures for the cards (next look, version 3.2). Only the pictures the team has made so far are
 * here; every other exercise shows the soft body figure for its area until the final thumbnails for all
 * exercises arrive from the video work.
 */
const PICTURES: Record<string, { src: string; position: string }> = {
  squat: { src: "/art/next/squats-on-foam-pad.jpg", position: "62% 50%" },
};

export function exercisePicture(slug: string, region: string): { src: string; photo: boolean; position?: string } {
  const p = PICTURES[slug];
  return p ? { src: p.src, photo: true, position: p.position } : { src: bodyArt(region), photo: false };
}

/** The picture on Home's "Today's session" card: the team's own start picture, a stand-in until the final ones. */
export const HOME_PICTURE = "/art/next/home-todays-session.jpg";
