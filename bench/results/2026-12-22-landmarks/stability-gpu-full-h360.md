# Skeleton stability (recorded video)

Raw = selected single-pose MediaPipe image landmarks after PoseIntegrity; drawn = current DisplaySmoother. The same distal display limit applies to every variant. Missing frames break metric windows. This is not a full camera replay (no multi-person selection or optional verification). Torso-length units. Separate from counting accuracy and capture-to-render latency.

Clips 90. Median jitter raw 0.0109 -> drawn 0.0060; frames with a limb spike raw 0.1% -> drawn 0.0% (median per clip); smoothing delay while moving: median 0 ms (whole frames), 3 ms (sub-frame); limb-length CV raw 0.124 -> drawn 0.124.

| clip | exercise | kind | frames | jitter raw | jitter drawn | spike frames raw % | drawn % | drawn delay ms | sub-frame delay ms | limb CV raw | limb CV drawn |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dr-bicep-curls-1 | elbow-flexion | drive | 951 | 0.0109 | 0.0066 | 0.1 | 0.1 | 0 | 3 | 0.518 | 0.499 |
| dr-bicep-curls-10 | elbow-flexion | drive | 101 | 0.0475 | 0.0317 | 14.6 | 6.1 | 0 | 3 | 0.385 | 0.359 |
| dr-bicep-curls-2 | elbow-flexion | drive | 102 | 0.0229 | 0.0122 | 5.1 | 4.0 | 0 | 3 | 0.122 | 0.120 |
| dr-bicep-curls-3 | elbow-flexion | drive | 178 | 0.0092 | 0.0037 | 0.0 | 0.0 | 0 | 20 | 0.042 | 0.047 |
| dr-bicep-curls-4 | elbow-flexion | drive | 214 | 0.0204 | 0.0174 | 0.5 | 0.5 | 0 | 3 | 0.206 | 0.193 |
| dr-bicep-curls-5 | elbow-flexion | drive | 150 | 0.0099 | 0.0060 | 0.0 | 0.0 | 0 | 3 | 0.046 | 0.047 |
| dr-bicep-curls-6 | elbow-flexion | drive | 150 | 0.0091 | 0.0040 | 2.0 | 2.0 | 0 | 3 | 0.052 | 0.050 |
| dr-bicep-curls-7 | elbow-flexion | drive | 105 | 0.0201 | 0.0143 | 0.0 | 0.0 | 0 | 3 | 0.115 | NaN |
| dr-bicep-curls-8 | elbow-flexion | drive | 288 | 0.0081 | 0.0038 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-bicep-curls-9 | elbow-flexion | drive | 293 | 0.0047 | 0.0019 | 0.0 | 0.0 | 0 | 13 | 0.047 | 0.046 |
| dr-calf-raises-1 | calf-raise | drive | 56 | 0.1834 | 0.1602 | 6.7 | 10.0 | 0 | 3 | 0.444 | 0.448 |
| dr-calf-raises-10 | calf-raise | drive | 169 | 0.0906 | 0.0531 | 3.2 | 3.2 | 0 | 10 | 0.481 | 0.473 |
| dr-calf-raises-11 | calf-raise | drive | 118 | 0.0156 | 0.0113 | 0.0 | 0.0 | 0 | 10 | 0.045 | 0.047 |
| dr-calf-raises-12 | calf-raise | drive | 623 | 0.0283 | 0.0203 | 2.4 | 2.2 | 0 | 3 | 0.424 | 0.425 |
| dr-calf-raises-13 | calf-raise | drive | 211 | 0.1080 | 0.0985 | 4.8 | 3.2 | 0 | 3 | 0.349 | 0.349 |
| dr-calf-raises-14 | calf-raise | drive | 422 | 0.1522 | 0.1306 | 6.8 | 4.1 | 0 | 3 | 0.303 | 0.301 |
| dr-calf-raises-2 | calf-raise | drive | 84 | 0.2781 | 0.2661 | 12.0 | 8.0 | 0 | 3 | 0.785 | 0.793 |
| dr-calf-raises-3 | calf-raise | drive | 127 | 0.1178 | 0.0998 | 8.2 | 6.1 | 0 | 3 | 0.575 | 0.577 |
| dr-calf-raises-4 | calf-raise | drive | 150 | 0.0144 | 0.0087 | 0.0 | 0.0 | 0 | 7 | 0.140 | 0.141 |
| dr-calf-raises-5 | calf-raise | drive | 88 | 0.1390 | 0.1100 | 2.0 | 0.0 | 0 | 3 | 0.456 | 0.457 |
| dr-calf-raises-6 | calf-raise | drive | 56 | 0.3966 | 0.6043 | 7.1 | 10.7 | 0 | 3 | 0.741 | 0.707 |
| dr-calf-raises-7 | calf-raise | drive | 205 | 0.1163 | 0.1018 | 2.6 | 2.0 | 0 | 3 | 0.537 | 0.514 |
| dr-calf-raises-8 | calf-raise | drive | 250 | 0.0110 | 0.0062 | 0.8 | 0.8 | 0 | 7 | 0.093 | 0.093 |
| dr-calf-raises-9 | calf-raise | drive | 216 | 0.2436 | 0.2026 | 2.2 | 0.5 | 0 | 3 | 1.127 | 0.943 |
| dr-glute-bridges-1.crdownload | glute-bridge | drive | 277 | 0.0069 | 0.0025 | 0.0 | 0.0 | 0 | 7 | 0.105 | 0.104 |
| dr-glute-bridges-1 | glute-bridge | drive | 192 | 0.0149 | 0.0074 | 1.1 | 1.1 | 0 | 7 | 0.132 | 0.132 |
| dr-glute-bridges-10 | glute-bridge | drive | 602 | 0.0021 | 0.0007 | 0.0 | 0.0 | 0 | 3 | 0.038 | 0.039 |
| dr-glute-bridges-11 | glute-bridge | drive | 910 | 0.0041 | 0.0013 | 0.1 | 0.1 | 0 | 7 | 0.084 | 0.084 |
| dr-glute-bridges-2.crdownload | glute-bridge | drive | 208 | 0.0163 | 0.0113 | 1.0 | 1.0 | 0 | 3 | 0.117 | 0.117 |
| dr-glute-bridges-2 | glute-bridge | drive | 107 | 0.0030 | 0.0011 | 0.0 | 0.0 | 0 | 17 | 0.027 | 0.026 |
| dr-glute-bridges-3 | glute-bridge | drive | 325 | 0.0044 | 0.0015 | 0.0 | 0.0 | 0 | 17 | 0.024 | 0.023 |
| dr-glute-bridges-4 | glute-bridge | drive | 302 | 0.0067 | 0.0024 | 0.0 | 0.0 | 0 | 23 | 0.041 | 0.039 |
| dr-glute-bridges-5 | glute-bridge | drive | 179 | 0.0098 | 0.0037 | 0.0 | 0.0 | 67 | 30 | 0.052 | 0.052 |
| dr-glute-bridges-6 | glute-bridge | drive | 100 | 0.0050 | 0.0021 | 0.0 | 0.0 | 0 | 17 | 0.033 | 0.033 |
| dr-glute-bridges-7 | glute-bridge | drive | 559 | 0.0031 | 0.0009 | 0.0 | 0.0 | 0 | 10 | 0.072 | 0.072 |
| dr-glute-bridges-8 | glute-bridge | drive | 479 | 0.0128 | 0.0050 | 0.7 | 0.2 | 0 | 3 | 0.183 | 0.168 |
| dr-glute-bridges-9 | glute-bridge | drive | 189 | 0.0059 | 0.0027 | 1.1 | 0.0 | 0 | 7 | 0.117 | 0.098 |
| dr-lunges-1 | forward-lunge | drive | 439 | 0.0061 | 0.0029 | 0.5 | 0.5 | 0 | 13 | 0.054 | 0.055 |
| dr-lunges-10 | forward-lunge | drive | 114 | 0.1745 | 0.1535 | 18.2 | 14.1 | 0 | 3 | 0.494 | 0.493 |
| dr-lunges-11 | forward-lunge | drive | 227 | 0.0097 | 0.0058 | 0.9 | 0.9 | 0 | 7 | 0.124 | 0.124 |
| dr-lunges-12 | forward-lunge | drive | 310 | 0.0255 | 0.0197 | 2.3 | 2.3 | 0 | 7 | 0.092 | 0.095 |
| dr-lunges-13 | forward-lunge | drive | 449 | 0.0444 | 0.0408 | 2.2 | 2.0 | 0 | 7 | 0.079 | 0.080 |
| dr-lunges-2 | forward-lunge | drive | 294 | 0.0179 | 0.0133 | 1.0 | 1.0 | 0 | 7 | 0.112 | 0.113 |
| dr-lunges-3 | forward-lunge | drive | 52 | 0.1577 | 0.1424 | 2.9 | 2.9 | 0 | 3 | 0.310 | 0.300 |
| dr-lunges-4 | forward-lunge | drive | 185 | 0.0231 | 0.0198 | 1.6 | 1.6 | 0 | 3 | 0.142 | 0.144 |
| dr-lunges-5 | forward-lunge | drive | 187 | 0.0218 | 0.0202 | 0.0 | 0.0 | 0 | 3 | 0.124 | 0.123 |
| dr-lunges-6 | forward-lunge | drive | 150 | 0.0184 | 0.0109 | 8.2 | 7.5 | 0 | 3 | 0.094 | 0.093 |
| dr-lunges-7 | forward-lunge | drive | 182 | 0.0140 | 0.0118 | 0.0 | 0.0 | 0 | 10 | 0.067 | 0.068 |
| dr-lunges-8 | forward-lunge | drive | 298 | 0.0146 | 0.0099 | 0.7 | 0.7 | 0 | 10 | 0.074 | 0.074 |
| dr-lunges-9 | forward-lunge | drive | 345 | 0.0066 | 0.0030 | 0.0 | 0.0 | 67 | 30 | 0.186 | 0.188 |
| dr-neck-lateral-flexion-1 | neck-side-bend | drive | 503 | 0.0022 | 0.0006 | 0.0 | 0.0 | 0 | 13 | 0.119 | 0.115 |
| dr-neck-lateral-flexion-2 | neck-side-bend | drive | 232 | 0.0071 | 0.0017 | 0.0 | 0.0 | 0 | 3 | 1.261 | 1.261 |
| dr-neck-lateral-flexion-3 | neck-side-bend | drive | 230 | 0.0387 | 0.0136 | 10.6 | 6.6 | 0 | 3 | 0.173 | 0.149 |
| dr-neck-lateral-flexion-4 | neck-side-bend | drive | 913 | 0.0023 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.201 | 0.220 |
| dr-neck-lateral-flexion-5 | neck-side-bend | drive | 449 | 0.0022 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.044 | 0.041 |
| dr-neck-rotation-1 | neck-rotation | drive | 229 | 0.0045 | 0.0013 | 0.0 | 0.0 | 0 | 13 | 0.051 | 0.050 |
| dr-neck-rotation-10 | neck-rotation | drive | 164 | 0.0255 | 0.0179 | 1.9 | 0.0 | 0 | 3 | 0.473 | 0.469 |
| dr-neck-rotation-11 | neck-rotation | drive | 202 | 0.0046 | 0.0014 | 0.0 | 0.0 | 0 | 3 | 0.130 | 0.131 |
| dr-neck-rotation-2 | neck-rotation | drive | 585 | 0.0022 | 0.0006 | 0.0 | 0.0 | 0 | 7 | 0.060 | 0.061 |
| dr-neck-rotation-3 | neck-rotation | drive | 297 | 0.0138 | 0.0063 | 0.0 | 0.0 | 0 | 7 | 0.263 | 0.257 |
| dr-neck-rotation-4 | neck-rotation | drive | 143 | 0.0138 | 0.0060 | 0.7 | 0.0 | 0 | 3 | 0.566 | 0.126 |
| dr-neck-rotation-5 | neck-rotation | drive | 330 | 0.0054 | 0.0020 | 0.9 | 0.6 | 0 | 3 | 0.114 | 0.111 |
| dr-neck-rotation-6 | neck-rotation | drive | 324 | 0.0047 | 0.0016 | 0.0 | 0.0 | 0 | – | 0.071 | 0.109 |
| dr-neck-rotation-7 | neck-rotation | drive | 226 | 0.0061 | 0.0032 | 0.0 | 0.0 | – | – | 0.039 | NaN |
| dr-neck-rotation-8 | neck-rotation | drive | 239 | 0.0057 | 0.0028 | 0.0 | 0.0 | 0 | 3 | 0.108 | 0.112 |
| dr-neck-rotation-9 | neck-rotation | drive | 516 | 0.0044 | 0.0020 | 0.0 | 0.0 | 0 | 3 | 0.178 | 0.162 |
| dr-shoulder-abduction-1 | shoulder-abduction | drive | 248 | 0.0021 | 0.0007 | 0.0 | 0.0 | 0 | 7 | 0.029 | 0.030 |
| dr-shoulder-abduction-2 | shoulder-abduction | drive | 593 | 0.0021 | 0.0006 | 0.0 | 0.0 | 0 | 7 | 0.108 | 0.107 |
| dr-shoulder-abduction-3 | shoulder-abduction | drive | 819 | 0.0017 | 0.0005 | 0.0 | 0.0 | 0 | 3 | 0.053 | 0.052 |
| dr-shoulder-abduction-4 | shoulder-abduction | drive | 90 | 0.0065 | 0.0019 | 8.0 | 6.9 | 0 | 3 | 0.123 | 0.126 |
| dr-shoulder-abduction-5 | shoulder-abduction | drive | 240 | 0.0026 | 0.0007 | 0.0 | 0.0 | 0 | 10 | 0.132 | 0.131 |
| dr-shoulder-abduction-6 | shoulder-abduction | drive | 204 | 0.0018 | 0.0005 | 0.0 | 0.0 | 0 | 13 | 0.026 | 0.027 |
| dr-shoulder-flexion-1 | shoulder-flexion | drive | 513 | 0.0031 | 0.0010 | 0.0 | 0.0 | 0 | 3 | 0.195 | 0.192 |
| dr-shoulder-flexion-2 | shoulder-flexion | drive | 833 | 0.0024 | 0.0007 | 0.1 | 0.0 | 0 | 3 | 0.192 | 0.193 |
| dr-shoulder-flexion-3 | shoulder-flexion | drive | 827 | 0.0027 | 0.0008 | 0.2 | 0.1 | 0 | 3 | 0.094 | 0.082 |
| dr-shoulder-flexion-4 | shoulder-flexion | drive | 668 | 0.0049 | 0.0018 | 0.8 | 0.9 | 0 | 7 | 0.055 | 0.054 |
| dr-shoulder-flexion-5 | shoulder-flexion | drive | 242 | 0.0032 | 0.0011 | 0.0 | 0.0 | 0 | 7 | 0.091 | 0.091 |
| dr-squat-1 | squat | drive | 156 | 0.0144 | 0.0081 | 7.8 | 7.2 | 0 | 10 | 0.085 | 0.084 |
| dr-squat-10 | squat | drive | 198 | 0.0436 | 0.0387 | 0.0 | 0.0 | 0 | 3 | 0.223 | 0.224 |
| dr-squat-11 | squat | drive | 313 | 0.0136 | 0.0101 | 0.0 | 0.0 | 0 | 10 | 0.139 | 0.140 |
| dr-squat-12 | squat | drive | 440 | 0.0074 | 0.0031 | 0.0 | 0.0 | 0 | 13 | 0.109 | 0.108 |
| dr-squat-13 | squat | drive | 420 | 0.0067 | 0.0034 | 0.0 | 0.0 | 0 | 10 | 0.406 | 0.405 |
| dr-squat-2 | squat | drive | 408 | 0.0069 | 0.0027 | 0.0 | 0.0 | 0 | 20 | 0.133 | 0.132 |
| dr-squat-3 | squat | drive | 177 | 0.0332 | 0.0207 | 1.2 | 0.0 | 0 | 10 | 0.174 | 0.177 |
| dr-squat-4 | squat | drive | 246 | 0.0098 | 0.0057 | 0.4 | 0.4 | 0 | 13 | 0.154 | 0.156 |
| dr-squat-5 | squat | drive | 362 | 0.0124 | 0.0075 | 0.6 | 0.6 | 0 | 20 | 0.177 | 0.177 |
| dr-squat-6 | squat | drive | 166 | 0.0748 | 0.0675 | 0.0 | 0.0 | 0 | 3 | 0.138 | 0.137 |
| dr-squat-7 | squat | drive | 127 | 0.0791 | 0.0767 | 0.0 | 0.0 | 0 | 3 | 0.135 | 0.138 |
| dr-squat-8 | squat | drive | 203 | 0.0270 | 0.0188 | 0.0 | 0.0 | 0 | 3 | 0.047 | 0.054 |
| dr-squat-9 | squat | drive | 187 | 0.0194 | 0.0152 | 0.5 | 0.5 | 0 | 7 | 0.154 | 0.154 |
