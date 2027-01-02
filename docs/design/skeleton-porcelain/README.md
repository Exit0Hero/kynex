# Skeleton concept E, "Porcelain" (prototype, 2 Jan 2027)

Design prototype only. **Not app code, not imported by the app, waiting for the owner's choice.**

- `bones.js` draws a sculpted 3D skeleton from one frame of already stabilised points. It measures, counts and smooths nothing.
- Limbs are solid (between tracked points). Hands, trunk, pelvis, neck and head are frosted: illustration worked out from tracked
  points, never measured. An unsure point fades its bones, then hides them. No face.
- Colour: aqua on the joints the exercise uses; red only where an existing engine form rule names the joint.
- `index.html` compares it with today's skeleton and concept D, at phone and computer size.

It will not run from this folder alone. The movement data and private clips stay outside the repository
(`mockups/skeleton-v1`), and three.js files go in `vendor/`.
