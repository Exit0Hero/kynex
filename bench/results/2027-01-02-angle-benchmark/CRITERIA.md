# Angle accuracy and elbow correction. Limits, written before the correction (2 Jan 2027)

**Reference:** COMFI (Zenodo 18163808, CC BY 4.0): 18 people, 4 cameras, laboratory joint centres and joint angles. People split before anything was analysed: 9 development, 9 verification (`data/ref-comfi/SPLIT.txt`). 3D-HPE (Zenodo 10408307) is development only: all its people have been looked at.
**Our pipeline:** the app's own pose model file, read on the laptop from the video.

**Three separate numbers, never mixed:** *model error* = our formula on the camera's points minus our formula on laboratory joint centres, same moment. *Formula error* = our formula on laboratory joint centres minus the laboratory joint angle. *Total* = both. Reported as mean absolute, root mean square, bias, 95th percentile, range error per recording, per camera and per person.

**Cause found on development data:** while the arm curls, the model's own forearm shrinks from 24 cm to 17 to 20 cm in seven of eight people. A forearm cannot shrink: depth towards the camera is lost.
**Correction to test (`limbLength`, off for everyone):** the forearm keeps the person's own length, learned from that person, and the missing part is put back as depth. No fixed number of degrees, no changed limit.

| | Limit on the 9 verification people |
|---|---|
| E1 | Elbow bent past 90 degrees: mean absolute model error at least 40 % lower |
| E2 | All elbow positions: root mean square error at least 20 % lower; 95th percentile not higher |
| E3 | No camera position more than 2 degrees worse |
| E4 | Gym curls: at least 80 % of the 49 shallow curls become full, limit unchanged |
| E5 | No genuine repetition lost; wrong curl counts in the 36-exercise table not up by more than 10 % |

At most two attempts on development people, then one run on verification people.

## Addition, same day: side leg raise angle measured from the line of the hips

Written after looking at the 9 development people only, before the marker files of the 9 verification people were opened.
**Cause found:** the reported angle used the trunk as its zero and a formula that blows up when the knee also comes forward. The laboratory measures the thigh against the pelvis. Two hip points give the pelvis's sideways tilt, so the angle can be taken from the hip line itself: `asin(thigh · hip line)`. One attempt.

| | Limit |
|---|---|
| F1 | 9 verification people, markers, leg raised more than 15 degrees sideways: mean absolute error at most 5 degrees and at least half the present error |
| F2 | Same people, whole recordings: root mean square error at most 5 degrees |
| F3 | Camera, development people (too few videos yet for verification): total error not higher than the present one |
| F4 | Reported only: no repetition counted, refused or changed anywhere |
