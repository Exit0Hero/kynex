import { hasVideo } from "./exercise-videos.ts";
import { bodyArt } from "./progress.ts";

/**
 * Exercise pictures for the cards (next look). Every exercise with a video (the 15 shown by video and the ten
 * starters) has its own picture (art/ex/<id>.jpg). The other camera exercises show the soft body figure for their
 * area until a matching picture exists. Add a line here when one does.
 */
const PICTURES: Record<string, { src: string; position: string }> = {};

export function exercisePicture(slug: string, region: string): { src: string; photo: boolean; position?: string } {
  if (hasVideo(slug)) return { src: `/art/ex/${slug}.jpg`, photo: true };
  const p = PICTURES[slug];
  return p ? { src: p.src, photo: true, position: p.position } : { src: bodyArt(region), photo: false };
}

/** The picture on Home's "Today's session" card: the team's own start picture, a stand-in until the final ones. */
export const HOME_PICTURE = "/art/next/home-todays-session.jpg";
