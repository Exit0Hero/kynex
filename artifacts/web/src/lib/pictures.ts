import { bodyArt } from "./progress.ts";

/**
 * Exercise pictures for the cards (next look). The video work's first set of 15 thumbnails (11 Dec 2026) is
 * for the clinic's own exercise list; only the squat is also one of this app's camera exercises, so only it
 * has a picture here. Every other exercise shows the soft body figure for its area until a matching
 * thumbnail exists. Add a line here when one does.
 */
const PICTURES: Record<string, { src: string; position: string }> = {
  squat: { src: "/art/next/squats-on-foam-pad.jpg", position: "56% 50%" },
};

export function exercisePicture(slug: string, region: string): { src: string; photo: boolean; position?: string } {
  const p = PICTURES[slug];
  return p ? { src: p.src, photo: true, position: p.position } : { src: bodyArt(region), photo: false };
}

/** The picture on Home's "Today's session" card: the team's own start picture, a stand-in until the final ones. */
export const HOME_PICTURE = "/art/next/home-todays-session.jpg";
