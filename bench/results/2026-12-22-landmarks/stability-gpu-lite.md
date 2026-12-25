# Skeleton stability (recorded video)

Raw = selected single-pose MediaPipe image landmarks after PoseIntegrity; drawn = current DisplaySmoother. The same distal display limit applies to every variant. Missing frames break metric windows. This is not a full camera replay (no multi-person selection or optional verification). Torso-length units. Separate from counting accuracy and capture-to-render latency.

Clips 91. Median jitter raw 0.0142 -> drawn 0.0076; frames with a limb spike raw 0.3% -> drawn 0.0% (median per clip); smoothing delay while moving: median 0 ms (whole frames), 3 ms (sub-frame); limb-length CV raw 0.141 -> drawn 0.137.

| clip | exercise | kind | frames | jitter raw | jitter drawn | spike frames raw % | drawn % | drawn delay ms | sub-frame delay ms | limb CV raw | limb CV drawn |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dr-bicep-curls-1 | elbow-flexion | drive | 1106 | 0.0361 | 0.0306 | 2.0 | 0.8 | 0 | 3 | 0.358 | 0.351 |
| dr-bicep-curls-10 | elbow-flexion | drive | 132 | 0.0796 | 0.0699 | 0.0 | 0.0 | 0 | 3 | 0.381 | 0.375 |
| dr-bicep-curls-2 | elbow-flexion | drive | 102 | 0.0276 | 0.0154 | 5.1 | 3.0 | 0 | 7 | 0.096 | 0.095 |
| dr-bicep-curls-3 | elbow-flexion | drive | 178 | 0.0089 | 0.0036 | 0.0 | 0.0 | 0 | 17 | 0.112 | 0.111 |
| dr-bicep-curls-4 | elbow-flexion | drive | 230 | 0.0442 | 0.0370 | 0.0 | 0.0 | 0 | 3 | 0.216 | 0.211 |
| dr-bicep-curls-5 | elbow-flexion | drive | 150 | 0.0120 | 0.0072 | 0.0 | 0.0 | 0 | 3 | 0.038 | 0.038 |
| dr-bicep-curls-6 | elbow-flexion | drive | 150 | 0.0101 | 0.0041 | 1.4 | 0.7 | 0 | 3 | 0.067 | 0.068 |
| dr-bicep-curls-7 | elbow-flexion | drive | 105 | 0.0299 | 0.0191 | 2.9 | 0.0 | 0 | 3 | 0.506 | NaN |
| dr-bicep-curls-8 | elbow-flexion | drive | 288 | 0.0098 | 0.0042 | 0.4 | 0.0 | 0 | 3 | 0.062 | NaN |
| dr-bicep-curls-9 | elbow-flexion | drive | 293 | 0.0044 | 0.0018 | 0.0 | 0.0 | 0 | 10 | 0.050 | 0.049 |
| dr-calf-raises-1.crdownload | calf-raise | drive | 172 | 0.2563 | 0.2341 | 19.7 | 17.9 | 0 | 3 | 1.052 | 1.057 |
| dr-calf-raises-1 | calf-raise | drive | 50 | 0.2508 | 0.2444 | 5.9 | 5.9 | 0 | 3 | 0.505 | 0.511 |
| dr-calf-raises-10 | calf-raise | drive | 221 | 0.1143 | 0.0811 | 7.2 | 7.9 | 0 | 3 | 0.462 | 0.458 |
| dr-calf-raises-11 | calf-raise | drive | 118 | 0.0169 | 0.0117 | 0.0 | 0.0 | 0 | 10 | 0.048 | 0.051 |
| dr-calf-raises-12 | calf-raise | drive | 682 | 0.0408 | 0.0290 | 3.9 | 3.4 | 0 | 3 | 0.302 | 0.300 |
| dr-calf-raises-13 | calf-raise | drive | 319 | 0.1508 | 0.1345 | 14.6 | 9.8 | 0 | 3 | 0.484 | 0.481 |
| dr-calf-raises-14 | calf-raise | drive | 647 | 0.1630 | 0.1387 | 11.0 | 8.3 | 0 | 3 | 0.407 | 0.411 |
| dr-calf-raises-2 | calf-raise | drive | 173 | 0.3268 | 0.3026 | 14.0 | 15.0 | 0 | 3 | 0.508 | 0.509 |
| dr-calf-raises-3 | calf-raise | drive | 252 | 0.2509 | 0.2193 | 26.7 | 23.9 | 0 | 3 | 0.456 | 0.459 |
| dr-calf-raises-4 | calf-raise | drive | 150 | 0.0242 | 0.0149 | 0.0 | 0.0 | 0 | 7 | 0.152 | 0.150 |
| dr-calf-raises-5 | calf-raise | drive | 92 | 0.1685 | 0.1515 | 10.2 | 2.0 | 0 | 3 | 0.373 | 0.422 |
| dr-calf-raises-6 | calf-raise | drive | 74 | 0.2818 | 0.2495 | 8.8 | 8.8 | 0 | 3 | 0.486 | 0.485 |
| dr-calf-raises-7 | calf-raise | drive | 273 | 0.1335 | 0.1204 | 2.4 | 1.4 | 0 | 3 | 0.525 | 0.521 |
| dr-calf-raises-8 | calf-raise | drive | 250 | 0.0140 | 0.0076 | 0.8 | 0.8 | 0 | 3 | 0.125 | 0.125 |
| dr-calf-raises-9 | calf-raise | drive | 177 | 0.2381 | 0.2311 | 4.0 | 4.8 | 0 | 3 | 0.633 | 0.706 |
| dr-glute-bridges-1.crdownload | glute-bridge | drive | 277 | 0.0138 | 0.0061 | 0.0 | 0.0 | 0 | 7 | 0.091 | 0.090 |
| dr-glute-bridges-1 | glute-bridge | drive | 192 | 0.0242 | 0.0124 | 1.6 | 2.1 | 0 | 10 | 0.126 | 0.124 |
| dr-glute-bridges-10 | glute-bridge | drive | 597 | 0.0026 | 0.0008 | 0.0 | 0.0 | 0 | 3 | 0.030 | 0.029 |
| dr-glute-bridges-11 | glute-bridge | drive | 911 | 0.0065 | 0.0020 | 0.3 | 0.3 | 0 | 7 | 0.071 | 0.072 |
| dr-glute-bridges-2.crdownload | glute-bridge | drive | 208 | 0.0297 | 0.0231 | 1.0 | 0.5 | 0 | 3 | 0.119 | 0.120 |
| dr-glute-bridges-2 | glute-bridge | drive | 107 | 0.0059 | 0.0020 | 0.0 | 0.0 | 0 | 27 | 0.040 | 0.036 |
| dr-glute-bridges-3 | glute-bridge | drive | 325 | 0.0094 | 0.0032 | 0.0 | 0.0 | 0 | 13 | 0.060 | 0.060 |
| dr-glute-bridges-4 | glute-bridge | drive | 302 | 0.0098 | 0.0035 | 0.0 | 0.0 | 0 | 20 | 0.066 | 0.066 |
| dr-glute-bridges-5 | glute-bridge | drive | 179 | 0.0148 | 0.0056 | 0.0 | 0.0 | 0 | 23 | 0.047 | 0.045 |
| dr-glute-bridges-6 | glute-bridge | drive | 100 | 0.0071 | 0.0028 | 0.0 | 0.0 | 0 | 17 | 0.024 | 0.022 |
| dr-glute-bridges-7 | glute-bridge | drive | 559 | 0.0086 | 0.0024 | 0.5 | 0.5 | 0 | 10 | 0.083 | 0.083 |
| dr-glute-bridges-8 | glute-bridge | drive | 425 | 0.0142 | 0.0056 | 0.8 | 0.5 | 0 | 3 | 0.169 | 0.167 |
| dr-glute-bridges-9 | glute-bridge | drive | 189 | 0.0082 | 0.0039 | 0.0 | 0.0 | 0 | 7 | 0.154 | 0.154 |
| dr-lunges-1 | forward-lunge | drive | 439 | 0.0079 | 0.0036 | 1.1 | 1.1 | 0 | 10 | 0.055 | 0.057 |
| dr-lunges-10 | forward-lunge | drive | 125 | 0.0729 | 0.0550 | 10.7 | 8.2 | 0 | 3 | 0.341 | 0.343 |
| dr-lunges-11 | forward-lunge | drive | 215 | 0.0211 | 0.0151 | 2.4 | 1.4 | 0 | 7 | 0.200 | 0.197 |
| dr-lunges-12 | forward-lunge | drive | 310 | 0.0310 | 0.0231 | 4.6 | 4.2 | 0 | 3 | 0.102 | 0.106 |
| dr-lunges-13 | forward-lunge | drive | 449 | 0.0512 | 0.0475 | 4.5 | 3.1 | 0 | 3 | 0.107 | 0.108 |
| dr-lunges-2 | forward-lunge | drive | 294 | 0.0224 | 0.0176 | 1.7 | 1.7 | 0 | 3 | 0.151 | 0.151 |
| dr-lunges-3 | forward-lunge | drive | 74 | 0.1599 | 0.1317 | 15.4 | 7.7 | 0 | 3 | 0.302 | 0.305 |
| dr-lunges-4 | forward-lunge | drive | 98 | 0.0378 | 0.0346 | 3.8 | 3.8 | 0 | 3 | 0.137 | 0.130 |
| dr-lunges-5 | forward-lunge | drive | 187 | 0.0255 | 0.0227 | 0.0 | 0.0 | 0 | 3 | 0.135 | 0.137 |
| dr-lunges-6 | forward-lunge | drive | 150 | 0.0229 | 0.0143 | 11.6 | 10.9 | 0 | 3 | 0.091 | 0.092 |
| dr-lunges-7 | forward-lunge | drive | 182 | 0.0155 | 0.0131 | 2.2 | 2.2 | 0 | 7 | 0.057 | 0.058 |
| dr-lunges-8 | forward-lunge | drive | 298 | 0.0184 | 0.0120 | 0.3 | 0.3 | 0 | 10 | 0.094 | 0.094 |
| dr-lunges-9 | forward-lunge | drive | 345 | 0.0082 | 0.0036 | 0.0 | 0.0 | 67 | 30 | 0.201 | 0.202 |
| dr-neck-lateral-flexion-1 | neck-side-bend | drive | 503 | 0.0052 | 0.0015 | 0.0 | 0.0 | 0 | 17 | 0.142 | 0.142 |
| dr-neck-lateral-flexion-2 | neck-side-bend | drive | 232 | 0.0065 | 0.0021 | 0.0 | 0.0 | 0 | 3 | 0.820 | 0.822 |
| dr-neck-lateral-flexion-3 | neck-side-bend | drive | 230 | 0.0399 | 0.0228 | 5.7 | 1.8 | 0 | 3 | 0.246 | 0.250 |
| dr-neck-lateral-flexion-4 | neck-side-bend | drive | 895 | 0.0035 | 0.0010 | 0.0 | 0.0 | 0 | 3 | 0.176 | 0.175 |
| dr-neck-lateral-flexion-5 | neck-side-bend | drive | 447 | 0.0110 | 0.0042 | 3.8 | 3.2 | 0 | 7 | 0.174 | 0.173 |
| dr-neck-rotation-1 | neck-rotation | drive | 229 | 0.0075 | 0.0024 | 0.4 | 0.4 | 0 | 3 | 0.077 | 0.078 |
| dr-neck-rotation-10 | neck-rotation | drive | 165 | 0.0209 | 0.0154 | 0.0 | 0.0 | 0 | 3 | 0.199 | 0.199 |
| dr-neck-rotation-11 | neck-rotation | drive | 202 | 0.0047 | 0.0016 | 0.0 | 0.0 | 0 | 3 | 0.107 | 0.105 |
| dr-neck-rotation-2 | neck-rotation | drive | 585 | 0.0045 | 0.0013 | 0.0 | 0.0 | 0 | 13 | 0.071 | 0.071 |
| dr-neck-rotation-3 | neck-rotation | drive | 297 | 0.0224 | 0.0123 | 0.0 | 0.0 | 0 | 3 | 0.256 | 0.254 |
| dr-neck-rotation-4 | neck-rotation | drive | 143 | 0.0194 | 0.0115 | 2.1 | 0.0 | 0 | 3 | 0.278 | 0.194 |
| dr-neck-rotation-5 | neck-rotation | drive | 330 | 0.0064 | 0.0025 | 1.8 | 0.0 | 0 | 3 | 0.119 | 0.067 |
| dr-neck-rotation-6 | neck-rotation | drive | 325 | 0.0098 | 0.0034 | 0.0 | 0.0 | 0 | 3 | 0.176 | 0.113 |
| dr-neck-rotation-7 | neck-rotation | drive | 226 | 0.0085 | 0.0047 | 0.0 | 0.0 | 0 | 7 | 0.056 | NaN |
| dr-neck-rotation-8 | neck-rotation | drive | 239 | 0.0105 | 0.0050 | 0.0 | 0.0 | 0 | 3 | 0.116 | NaN |
| dr-neck-rotation-9 | neck-rotation | drive | 516 | 0.0061 | 0.0025 | 0.0 | 0.0 | 0 | 3 | 0.154 | 0.184 |
| dr-shoulder-abduction-1 | shoulder-abduction | drive | 248 | 0.0032 | 0.0010 | 0.0 | 0.0 | 0 | 7 | 0.026 | 0.026 |
| dr-shoulder-abduction-2 | shoulder-abduction | drive | 593 | 0.0035 | 0.0010 | 0.0 | 0.0 | 0 | 7 | 0.119 | 0.119 |
| dr-shoulder-abduction-3 | shoulder-abduction | drive | 819 | 0.0024 | 0.0008 | 0.0 | 0.0 | 0 | 3 | 0.073 | 0.073 |
| dr-shoulder-abduction-4 | shoulder-abduction | drive | 90 | 0.0094 | 0.0026 | 10.3 | 10.3 | 0 | 3 | 0.244 | 0.253 |
| dr-shoulder-abduction-5 | shoulder-abduction | drive | 239 | 0.0068 | 0.0019 | 0.0 | 0.0 | 0 | 17 | 0.112 | 0.113 |
| dr-shoulder-abduction-6 | shoulder-abduction | drive | 208 | 0.0039 | 0.0011 | 0.0 | 0.0 | 0 | 13 | 0.030 | 0.033 |
| dr-shoulder-flexion-1 | shoulder-flexion | drive | 514 | 0.0059 | 0.0019 | 0.0 | 0.2 | 0 | 3 | 0.200 | 0.200 |
| dr-shoulder-flexion-2 | shoulder-flexion | drive | 833 | 0.0035 | 0.0010 | 0.1 | 0.1 | 0 | 3 | 0.206 | 0.206 |
| dr-shoulder-flexion-3 | shoulder-flexion | drive | 827 | 0.0047 | 0.0013 | 0.0 | 0.0 | 0 | 3 | 0.060 | 0.060 |
| dr-shoulder-flexion-4 | shoulder-flexion | drive | 668 | 0.0076 | 0.0025 | 0.2 | 0.2 | 0 | 3 | 0.108 | 0.108 |
| dr-shoulder-flexion-5 | shoulder-flexion | drive | 242 | 0.0054 | 0.0018 | 0.0 | 0.0 | 0 | 3 | 0.079 | 0.076 |
| dr-squat-1 | squat | drive | 156 | 0.0149 | 0.0086 | 0.0 | 0.0 | 0 | 13 | 0.049 | 0.051 |
| dr-squat-10 | squat | drive | 217 | 0.0519 | 0.0448 | 0.5 | 0.0 | 0 | 3 | 0.288 | 0.279 |
| dr-squat-11 | squat | drive | 313 | 0.0171 | 0.0121 | 0.3 | 0.3 | 0 | 10 | 0.113 | 0.114 |
| dr-squat-12 | squat | drive | 440 | 0.0106 | 0.0043 | 0.0 | 0.0 | 0 | 13 | 0.085 | 0.085 |
| dr-squat-13 | squat | drive | 420 | 0.0114 | 0.0056 | 0.0 | 0.0 | 0 | 7 | 0.267 | 0.266 |
| dr-squat-2 | squat | drive | 408 | 0.0078 | 0.0030 | 0.0 | 0.0 | 0 | 20 | 0.141 | 0.141 |
| dr-squat-3 | squat | drive | 178 | 0.0387 | 0.0237 | 4.0 | 4.0 | 0 | 7 | 0.157 | 0.153 |
| dr-squat-4 | squat | drive | 246 | 0.0124 | 0.0072 | 0.4 | 0.8 | 0 | 10 | 0.198 | 0.194 |
| dr-squat-5 | squat | drive | 362 | 0.0130 | 0.0077 | 0.0 | 0.0 | 0 | 20 | 0.149 | 0.149 |
| dr-squat-6 | squat | drive | 156 | 0.1365 | 0.1239 | 3.0 | 2.2 | 0 | 3 | 0.218 | 0.219 |
| dr-squat-7 | squat | drive | 127 | 0.0813 | 0.0756 | 0.0 | 0.0 | 0 | 3 | 0.114 | 0.117 |
| dr-squat-8 | squat | drive | 203 | 0.0288 | 0.0222 | 0.0 | 0.0 | 0 | 3 | 0.044 | 0.046 |
| dr-squat-9 | squat | drive | 187 | 0.0243 | 0.0196 | 2.2 | 1.6 | 0 | 7 | 0.176 | 0.177 |
