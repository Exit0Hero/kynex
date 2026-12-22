# Face and Hand Landmarker: would they improve regional movement intelligence? (23 Dec 2026)

Evidence tiers: SOURCE, RECORDED VIDEO (16 neck clips, GPU Full pose landmarks), earlier SIMULATED/INTEGRATION
results quoted from `../2026-12-10-extended/regional-models.md` (sandbox CPU, not a phone).

## What the exercises need

| Region | Live camera exercises | What they measure today (pose model) | What a regional model could add |
|---|---|---|---|
| Neck | neck rotation, neck side bend, chin tuck | head turn / tilt from nose and ears | Face Landmarker: a head rotation matrix (yaw, pitch, roll) from 478 face points |
| Hand / wrist | none in the live catalogue (elbow flexion counts the elbow, not the hand) | – | Hand Landmarker: 21 points per hand, finger and wrist angles |

## Pose alone on the 16 neck recordings (RECORDED VIDEO)

| | neck rotation (11) | neck side bend (5) |
|---|---|---|
| nose and both ears seen (visibility > 0.5) | 100 % of frames on every clip | 100 % on every clip |
| median visibility, nose / ears | 0.99-1.00 | 1.00 |
| a hip inside the picture | 4 of 11 clips (the other 7: 0-31 % of frames) | 1 of 5 clips |
| clips where counting started (`../2026-12-23-misses`) | 4 | 1 |

The head points the neck exercises use are already seen on every frame. The neck clips fail earlier: 11 of 16
recordings are cropped at the chest, so subject selection (which anchors the person on a shoulder and the hip below
it) never accepts the person. The app's own guidance asks for "head to hips in view". A face model does not change
this, because it needs the same person selection first.

## Earlier measurements of the two models (quoted, 10 Dec, sandbox CPU, not re-measured)
- Hand: 98-100 % detection on Google's reference hand video down to a hand about 90 px across; none below about 45 px.
  At the 1.5-2.2 m distance a full-body camera needs, a hand is typically below that size.
- Face: found on 96-100 % of body frames in the two development videos. On 82 of 120 frames in one of them the face
  was below the 14 px eye-distance size rule.
- Cost: running hands + face beside pose raised the pose model's p95 frame time by 43 % in the worst case. On the
  owner's phone pose alone already takes 54 ms (`../2026-12-22-heavy-phone`).

## Verdict

**Not worth integrating now; nothing changed.**
1. Hand Landmarker: no live exercise measures the hand or the wrist, and at full-body distance hands fall near or below
   the size the model can see. No use until a hand or wrist exercise exists with close-up framing.
2. Face Landmarker: the only plausible gain is a more exact neck angle (yaw, pitch, roll) for neck rotation, side bend
   and chin tuck. Today's neck problem is framing, not angle precision. Judging the angle gain needs a reference
   angle (a head-mounted IMU or a goniometer: PHYSICAL tier), and none of the recordings has one. The model file is
   not on this computer. The pinned download in `artifacts/web/scripts/secondary-assets.mjs --regional` fetches the
   npm package `ptmaker-vision-models@1.1.0` (about 37 MB unpacked), which was not downloaded for this.
3. The measurable next step for neck exercises is an owner decision, not a model: should the neck exercises accept a
   head-and-shoulders view (no hips)? That needs a different subject anchor and a re-check on the 11 cropped clips.

Frozen criteria if Face Landmarker is tried later (one attempt): on a recording with a reference head angle,
the face-matrix yaw error must be at least 30 % lower than the pose ear-nose yaw, with no change in neck rep counts.
On the owner's phone, the pose frame time may rise by no more than 10 %.
