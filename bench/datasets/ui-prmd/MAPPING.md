# UI-PRMD -> Kynex joint mapping (test infrastructure only)

Source: Vakanski et al., Data 2018, 3(1):2 (PMC5773117). Licence: ODC PDDL 1.0. Official site
(webpages.uidaho.edu/ui-prmd) unreachable on 12 Dec 2026 (redirect to a 404 page; data links 403): NOT downloaded yet.
Expected layout once available: Segmented Movements/{Kinect,Vicon}/{Positions,Angles}/mXX_sYY_eZZ_{positions,angles}.txt,
incorrect episodes under "Incorrect Movements" with suffix _inc. Comma-separated ASCII, no header.

**Not validation of RGB camera tracking.** Skeleton replay feeds idealised joint positions straight into the engine;
it bypasses the camera, the pose model and its errors. It tests counting/segmentation logic against an independent
skeleton, nothing more.

## Coordinate systems and units
| | UI-PRMD Kinect | UI-PRMD Vicon | Kynex PoseFrame |
|---|---|---|---|
| Rate | 30 Hz | 100 Hz | any (timestamps) |
| Units | mm | mm | world: metres; image: 0..1 of the picture |
| Positions | Waist absolute (Kinect frame); 21 others RELATIVE to parent | 39 markers | world: hip-centred, y DOWN (MediaPipe) |
| Angles | Euler YXZ, degrees | Euler YXZ, degrees (117 values) | computed by the engine from positions |
Kinect camera frame assumed: x to the sensor's left, y up, z away from the sensor (axis directions are not stated in the
paper: confirm on the first file by checking that the head is above the feet). Conversion: absolute = waist + sum of
parent offsets; metres = mm / 1000; y flipped to point down; world re-centred on the hip midpoint.
Image coordinates are SYNTHESISED by orthographic projection of the world skeleton for a chosen camera view (front or
side), scaled so the body fills 70 % of the picture height. They are not camera observations.

## Kinect joints (22, file order) -> MediaPipe landmark
| # | UI-PRMD joint | parent | MediaPipe | note |
|---|---|---|---|---|
| 0 | Waist | - | (hip midpoint; not a landmark) | root |
| 1 | Spine | 0 | - | |
| 2 | Chest | 1 | - | |
| 3 | Neck | 2 | - | |
| 4 | Head | 3 | 0 nose | ESTIMATED (head centre, not nose) |
| 5 | Head tip | 4 | - | |
| 6 | Left collar | 2 | - | |
| 7 | Left upper arm | 6 | 11 left shoulder | joint at the start of the segment |
| 8 | Left forearm | 7 | 13 left elbow | |
| 9 | Left hand | 8 | 15 left wrist | approximate |
| 10 | Right collar | 2 | - | |
| 11 | Right upper arm | 10 | 12 right shoulder | |
| 12 | Right forearm | 11 | 14 right elbow | |
| 13 | Right hand | 12 | 16 right wrist | approximate |
| 14 | Left upper leg | 0 | 23 left hip | |
| 15 | Left lower leg | 14 | 25 left knee | |
| 16 | Left foot | 15 | 27 left ankle | |
| 17 | Left leg toes | 16 | 31 left foot index | |
| 18 | Right upper leg | 0 | 24 right hip | |
| 19 | Right lower leg | 18 | 26 right knee | |
| 20 | Right foot | 19 | 28 right ankle | |
| 21 | Right leg toes | 20 | 32 right foot index | |
The parent hierarchy above is the standard Kinect skeleton order; the paper gives joint order but not parents explicitly:
verify on real files (bone lengths must stay constant over time).
Missing in UI-PRMD (marked absent, presence 0): eyes, ears, mouth (1-10), hand points 17-22, heels 29-30.
Consequence: exercises whose counting or framing uses the heels (calf raise) or the face cannot be replayed.

## Movement mapping
| UI-PRMD | Kynex exercise | compatibility |
|---|---|---|
| m01 deep squat | squat (front) | direct |
| m03 inline lunge | forward-lunge (side) | approximate (narrow stance) |
| m05 sit to stand | sit-to-stand (side) | direct |
| m07 standing shoulder abduction | shoulder-abduction (front) | direct |
| m10 standing shoulder scaption | - | none (plane between flexion and abduction) |
| m02 hurdle step, m04 side lunge, m06 standing SLR, m08 shoulder extension, m09 shoulder rotation | - | no Kynex equivalent (our straight-leg raise is supine) |
Each segmented episode is one repetition: expected count = 1 per correct file; "_inc" files are the incorrect set
(expected: not counted as full, or flagged). Original coordinates and angle files are kept untouched; converted
output goes to cache/uiprmd/ only.

## CORRECTION (13 Dec 2026, from the real files)

The assumptions above were written before the data was available. Two of them are wrong for the real
`Movements/Kinect` files:

1. **"Positions" are not joint positions.** Joint 0 (Waist) is absolute. Every other row entry is a *constant bone offset
   in the parent's local frame*: for example, the left forearm offset is (28.7, 0, 0) in every frame. Summing offsets
   without rotation gives a frozen skeleton. Real positions need forward kinematics with the `Angles` file (`fk()` in
   uiprmd.mts): Euler angles in degrees, file order Y X Z, R = Ry·Rx·Rz, global R_j = R_parent·R_j,
   x_j = x_parent + R_parent·offset_j.
   - The paper does not state this convention. It was **selected by plausibility** among 4 variants:
     - head above the feet in every frame;
     - standing shoulder abduction: arm 18–170°, other arm at the side, knees straight (173–177°);
     - deep squat: knee to 77°, arms raised.
   - Treat it as unverified.
2. **Units look like centimetres, not millimetres.** Head-tip to toes is 139–188 units across subjects. This is inferred,
   not verified, so MPJPE in millimetres must not be reported from this data.

Also:
- The rows are whitespace-separated, not comma-separated.
- Bone offsets vary slightly from frame to frame (limb-length CV is about 1–2 % while still and 3–6 % while moving):
  they are Kinect's per-frame estimates.
- The Vicon files hold 39 positions with no labels in the local documentation, so they are kept but NOT mapped.
- For a side view, the converter now also rotates the 3D world skeleton (the engine's body-turn estimate uses it).
