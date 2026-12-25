# Skeleton stability (recorded video)

Raw = MediaPipe image landmarks after PoseIntegrity; drawn = DisplaySmoother output (the patient overlay). Torso-length units. Separate from counting accuracy and from capture-to-render latency.

Clips 65. Median jitter raw 0.0141 -> drawn 0.0086; frames with a limb spike raw 0.0% -> drawn 0.2% (median per clip); smoothing delay while moving: median 0 ms (at the clip frame rate).

| clip | exercise | kind | frames | jitter raw | jitter drawn | spike frames raw % | drawn % | drawn delay ms |
|---|---|---|---|---|---|---|---|---|
| dr-bicep-curls-3 | elbow-flexion | drive | 178 | 0.0090 | 0.0034 | 0.0 | 0.0 | 0 |
| dr-bicep-curls-7 | elbow-flexion | drive | 105 | 0.0209 | 0.0171 | 0.0 | 0.0 | 0 |
| dr-calf-raises-1 | calf-raise | drive | 93 | 0.2416 | 0.3032 | 5.6 | 6.7 | 0 |
| dr-calf-raises-10 | calf-raise | drive | 148 | 0.1072 | 0.0979 | 5.5 | 9.7 | 0 |
| dr-calf-raises-11 | calf-raise | drive | 118 | 0.0148 | 0.0115 | 0.0 | 0.0 | 0 |
| dr-calf-raises-12 | calf-raise | drive | 661 | 0.0324 | 0.0297 | 2.6 | 2.6 | 0 |
| dr-calf-raises-13 | calf-raise | drive | 245 | 0.1280 | 0.1148 | 7.4 | 7.0 | 0 |
| dr-calf-raises-14 | calf-raise | drive | 372 | 0.2038 | 0.2002 | 10.6 | 13.8 | 0 |
| dr-calf-raises-2 | calf-raise | drive | 121 | 0.5330 | 0.6276 | 7.6 | 12.7 | 0 |
| dr-calf-raises-3 | calf-raise | drive | 180 | 0.3624 | 0.3305 | 10.2 | 11.3 | 0 |
| dr-calf-raises-4 | calf-raise | drive | 150 | 0.0201 | 0.0121 | 0.0 | 0.0 | 0 |
| dr-calf-raises-5 | calf-raise | drive | 105 | 0.2238 | 0.1892 | 3.9 | 3.9 | 0 |
| dr-calf-raises-6 | calf-raise | drive | 72 | 0.6350 | 0.6393 | 10.1 | 4.3 | 0 |
| dr-calf-raises-7 | calf-raise | drive | 152 | 0.2080 | 0.2147 | 4.7 | 8.7 | 0 |
| dr-calf-raises-8 | calf-raise | drive | 250 | 0.0114 | 0.0065 | 0.8 | 0.8 | 0 |
| dr-calf-raises-9 | calf-raise | drive | 234 | 0.3062 | 0.3754 | 3.5 | 1.7 | 0 |
| dr-glute-bridges-10 | glute-bridge | drive | 603 | 0.0020 | 0.0007 | 0.0 | 0.2 | 0 |
| dr-glute-bridges-11 | glute-bridge | drive | 802 | 0.0048 | 0.0016 | 0.1 | 0.1 | 0 |
| dr-glute-bridges-2 | glute-bridge | drive | 107 | 0.0038 | 0.0013 | 0.0 | 0.0 | 0 |
| dr-glute-bridges-6 | glute-bridge | drive | 100 | 0.0055 | 0.0022 | 0.0 | 0.0 | 0 |
| dr-glute-bridges-9 | glute-bridge | drive | 189 | 0.0068 | 0.0030 | 0.0 | 0.0 | 0 |
| dr-lunges-1 | forward-lunge | drive | 439 | 0.0065 | 0.0030 | 0.9 | 0.9 | 0 |
| dr-lunges-10 | forward-lunge | drive | 116 | 0.0874 | 0.0761 | 14.2 | 13.3 | 0 |
| dr-lunges-11 | forward-lunge | drive | 227 | 0.0096 | 0.0058 | 0.0 | 0.0 | 0 |
| dr-lunges-12 | forward-lunge | drive | 310 | 0.0254 | 0.0203 | 1.6 | 1.6 | 0 |
| dr-lunges-13 | forward-lunge | drive | 449 | 0.0428 | 0.0391 | 1.6 | 1.3 | 0 |
| dr-lunges-2 | forward-lunge | drive | 294 | 0.0177 | 0.0140 | 0.7 | 0.7 | 0 |
| dr-lunges-3 | forward-lunge | drive | 36 | 0.2883 | 0.2747 | 3.0 | 3.0 | 0 |
| dr-lunges-4 | forward-lunge | drive | 185 | 0.0229 | 0.0206 | 2.2 | 0.5 | 0 |
| dr-lunges-5 | forward-lunge | drive | 187 | 0.0219 | 0.0201 | 0.5 | 0.5 | 0 |
| dr-lunges-6 | forward-lunge | drive | 150 | 0.0210 | 0.0138 | 9.5 | 7.5 | 0 |
| dr-lunges-7 | forward-lunge | drive | 182 | 0.0142 | 0.0116 | 0.0 | 0.0 | 0 |
| dr-lunges-8 | forward-lunge | drive | 298 | 0.0141 | 0.0097 | 0.3 | 0.3 | 0 |
| dr-lunges-9 | forward-lunge | drive | 345 | 0.0065 | 0.0030 | 0.0 | 0.0 | 67 |
| dr-neck-lateral-flexion-1 | neck-side-bend | drive | 503 | 0.0026 | 0.0008 | 0.0 | 0.0 | 0 |
| dr-neck-lateral-flexion-2 | neck-side-bend | drive | 232 | 0.0071 | 0.0020 | 0.0 | 0.0 | 0 |
| dr-neck-lateral-flexion-3 | neck-side-bend | drive | 230 | 0.0312 | 0.0122 | 10.6 | 6.2 | 0 |
| dr-neck-lateral-flexion-4 | neck-side-bend | drive | 900 | 0.0025 | 0.0007 | 0.0 | 0.0 | 0 |
| dr-neck-lateral-flexion-5 | neck-side-bend | drive | 444 | 0.0033 | 0.0011 | 1.1 | 2.9 | 0 |
| dr-neck-rotation-1 | neck-rotation | drive | 229 | 0.0050 | 0.0014 | 0.0 | 0.0 | 0 |
| dr-neck-rotation-10 | neck-rotation | drive | 164 | 0.0251 | 0.0187 | 1.2 | 0.6 | 0 |
| dr-neck-rotation-11 | neck-rotation | drive | 202 | 0.0048 | 0.0013 | 0.0 | 0.0 | 0 |
| dr-neck-rotation-3 | neck-rotation | drive | 287 | 0.0143 | 0.0083 | 0.0 | 0.4 | 0 |
| dr-shoulder-abduction-1 | shoulder-abduction | drive | 248 | 0.0025 | 0.0008 | 0.0 | 0.0 | 0 |
| dr-shoulder-abduction-2 | shoulder-abduction | drive | 594 | 0.0025 | 0.0007 | 0.0 | 0.0 | 0 |
| dr-shoulder-abduction-3 | shoulder-abduction | drive | 819 | 0.0021 | 0.0007 | 0.0 | 0.0 | 0 |
| dr-shoulder-abduction-4 | shoulder-abduction | cg-animation | 84 | 0.0071 | 0.0022 | 19.8 | 18.5 | 0 |
| dr-shoulder-abduction-5 | shoulder-abduction | cg-animation | 240 | 0.0034 | 0.0009 | 0.8 | 0.8 | 0 |
| dr-shoulder-abduction-6 | shoulder-abduction | cg-animation | 203 | 0.0022 | 0.0006 | 0.0 | 0.0 | 0 |
| dr-shoulder-flexion-1 | shoulder-flexion | drive | 513 | 0.0037 | 0.0011 | 0.0 | 0.0 | 0 |
| dr-shoulder-flexion-2 | shoulder-flexion | drive | 833 | 0.0032 | 0.0009 | 0.0 | 0.0 | 0 |
| dr-shoulder-flexion-3 | shoulder-flexion | drive | 827 | 0.0031 | 0.0010 | 0.0 | 0.0 | 0 |
| dr-shoulder-flexion-4 | shoulder-flexion | drive | 667 | 0.0057 | 0.0020 | 1.1 | 1.1 | 0 |
| dr-shoulder-flexion-5 | shoulder-flexion | drive | 242 | 0.0036 | 0.0012 | 0.0 | 0.0 | 0 |
| dr-squat-1 | squat | drive | 156 | 0.0140 | 0.0086 | 2.6 | 2.6 | 0 |
| dr-squat-10 | squat | drive | 200 | 0.0463 | 0.0387 | 0.0 | 0.0 | 0 |
| dr-squat-11 | squat | drive | 313 | 0.0147 | 0.0108 | 0.3 | 0.3 | 0 |
| dr-squat-12 | squat | drive | 440 | 0.0090 | 0.0037 | 0.0 | 0.0 | 0 |
| dr-squat-13 | squat | drive | 420 | 0.0090 | 0.0044 | 0.0 | 0.0 | 0 |
| dr-squat-2 | squat | drive | 408 | 0.0061 | 0.0023 | 0.0 | 0.0 | 0 |
| dr-squat-3 | squat | drive | 178 | 0.0321 | 0.0201 | 0.0 | 0.0 | 0 |
| dr-squat-4 | squat | drive | 246 | 0.0092 | 0.0055 | 0.0 | 0.0 | 0 |
| dr-squat-7 | squat | drive | 127 | 0.0775 | 0.0740 | 0.0 | 0.0 | 0 |
| dr-squat-8 | squat | drive | 203 | 0.0269 | 0.0193 | 0.0 | 0.0 | 0 |
| dr-squat-9 | squat | drive | 187 | 0.0207 | 0.0163 | 1.1 | 0.5 | 0 |
