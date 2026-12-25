# Skeleton stability (recorded video)

Raw = selected single-pose MediaPipe image landmarks after PoseIntegrity; drawn = current DisplaySmoother. The same distal display limit applies to every variant. Missing frames break metric windows. This is not a full camera replay (no multi-person selection or optional verification). Torso-length units. Separate from counting accuracy and capture-to-render latency.

Clips 90. Median jitter raw 0.0119 -> drawn 0.0062; frames with a limb spike raw 0.0% -> drawn 0.0% (median per clip); smoothing delay while moving: median 0 ms (whole frames), 3 ms (sub-frame); limb-length CV raw 0.116 -> drawn 0.116.

| clip | exercise | kind | frames | jitter raw | jitter drawn | spike frames raw % | drawn % | drawn delay ms | sub-frame delay ms | limb CV raw | limb CV drawn |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dr-bicep-curls-1 | elbow-flexion | drive | 900 | 0.0132 | 0.0081 | 0.6 | 0.4 | 0 | 3 | 0.397 | 0.406 |
| dr-bicep-curls-10 | elbow-flexion | drive | 113 | 0.0703 | 0.0572 | 6.5 | 2.2 | 0 | 3 | 0.388 | 0.384 |
| dr-bicep-curls-2 | elbow-flexion | drive | 101 | 0.0213 | 0.0117 | 3.1 | 3.1 | 0 | 3 | 0.108 | 0.110 |
| dr-bicep-curls-3 | elbow-flexion | drive | 178 | 0.0083 | 0.0034 | 0.0 | 0.0 | 0 | 17 | 0.050 | 0.054 |
| dr-bicep-curls-4 | elbow-flexion | drive | 232 | 0.0315 | 0.0282 | 0.9 | 0.5 | 0 | 3 | 0.238 | 0.241 |
| dr-bicep-curls-5 | elbow-flexion | drive | 150 | 0.0116 | 0.0069 | 0.7 | 1.4 | 0 | 3 | 0.050 | 0.051 |
| dr-bicep-curls-6 | elbow-flexion | drive | 150 | 0.0094 | 0.0036 | 2.7 | 2.7 | 0 | 3 | 0.049 | 0.048 |
| dr-bicep-curls-7 | elbow-flexion | drive | 105 | 0.0225 | 0.0172 | 0.0 | 0.0 | 0 | 3 | 0.111 | NaN |
| dr-bicep-curls-8 | elbow-flexion | drive | 288 | 0.0085 | 0.0041 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-bicep-curls-9 | elbow-flexion | drive | 293 | 0.0041 | 0.0017 | 0.0 | 0.0 | 0 | 13 | 0.043 | 0.042 |
| dr-calf-raises-1 | calf-raise | drive | 45 | 0.3081 | 0.2580 | 20.6 | 11.8 | 0 | 3 | 0.461 | 0.455 |
| dr-calf-raises-10 | calf-raise | drive | 347 | 0.0473 | 0.0211 | 11.1 | 10.5 | 0 | 3 | 0.275 | 0.261 |
| dr-calf-raises-11 | calf-raise | drive | 118 | 0.0154 | 0.0110 | 0.0 | 0.0 | 0 | 10 | 0.047 | 0.050 |
| dr-calf-raises-12 | calf-raise | drive | 636 | 0.0348 | 0.0273 | 2.3 | 2.3 | 0 | 3 | 0.403 | 0.405 |
| dr-calf-raises-13 | calf-raise | drive | 144 | 0.1100 | 0.0938 | 5.0 | 3.3 | 0 | 3 | 0.551 | 0.553 |
| dr-calf-raises-14 | calf-raise | drive | 508 | 0.1573 | 0.1306 | 9.7 | 7.7 | 0 | 3 | 0.347 | 0.343 |
| dr-calf-raises-2 | calf-raise | drive | 128 | 0.2908 | 0.2679 | 0.0 | 4.2 | 0 | 3 | 0.451 | 0.453 |
| dr-calf-raises-3 | calf-raise | drive | 142 | 0.1159 | 0.0935 | 8.6 | 10.0 | 0 | 3 | 0.498 | 0.501 |
| dr-calf-raises-4 | calf-raise | drive | 150 | 0.0196 | 0.0122 | 0.7 | 0.7 | 0 | 7 | 0.150 | 0.150 |
| dr-calf-raises-5 | calf-raise | drive | 89 | 0.1443 | 0.1277 | 3.4 | 5.1 | 0 | 3 | 0.371 | 0.415 |
| dr-calf-raises-6 | calf-raise | drive | 90 | 0.3304 | 0.2968 | 17.9 | 16.1 | 0 | 3 | 0.735 | 0.755 |
| dr-calf-raises-7 | calf-raise | drive | 206 | 0.1423 | 0.1296 | 5.1 | 4.4 | 0 | 3 | 0.490 | 0.492 |
| dr-calf-raises-8 | calf-raise | drive | 250 | 0.0115 | 0.0062 | 0.8 | 0.8 | 0 | 7 | 0.082 | 0.083 |
| dr-calf-raises-9 | calf-raise | drive | 217 | 0.2461 | 0.2230 | 3.7 | 1.6 | 0 | 3 | 0.905 | 0.876 |
| dr-glute-bridges-1.crdownload | glute-bridge | drive | 277 | 0.0078 | 0.0030 | 0.0 | 0.0 | 0 | 7 | 0.111 | 0.109 |
| dr-glute-bridges-1 | glute-bridge | drive | 192 | 0.0195 | 0.0098 | 1.1 | 1.1 | 0 | 7 | 0.176 | 0.174 |
| dr-glute-bridges-10 | glute-bridge | drive | 597 | 0.0020 | 0.0007 | 0.0 | 0.0 | 0 | 3 | 0.037 | 0.038 |
| dr-glute-bridges-11 | glute-bridge | drive | 910 | 0.0049 | 0.0015 | 0.1 | 0.1 | 0 | 7 | 0.078 | 0.077 |
| dr-glute-bridges-2.crdownload | glute-bridge | drive | 207 | 0.0195 | 0.0145 | 1.0 | 1.0 | 0 | 3 | 0.125 | 0.126 |
| dr-glute-bridges-2 | glute-bridge | drive | 107 | 0.0032 | 0.0011 | 0.0 | 0.0 | 0 | 20 | 0.025 | 0.025 |
| dr-glute-bridges-3 | glute-bridge | drive | 325 | 0.0072 | 0.0024 | 0.0 | 0.0 | 0 | 17 | 0.031 | 0.030 |
| dr-glute-bridges-4 | glute-bridge | drive | 302 | 0.0079 | 0.0027 | 0.0 | 0.0 | 0 | 23 | 0.047 | 0.046 |
| dr-glute-bridges-5 | glute-bridge | drive | 179 | 0.0126 | 0.0044 | 0.0 | 0.0 | 67 | 30 | 0.045 | 0.043 |
| dr-glute-bridges-6 | glute-bridge | drive | 100 | 0.0056 | 0.0023 | 0.0 | 0.0 | 0 | 17 | 0.033 | 0.035 |
| dr-glute-bridges-7 | glute-bridge | drive | 559 | 0.0045 | 0.0012 | 0.0 | 0.0 | 0 | 10 | 0.068 | 0.067 |
| dr-glute-bridges-8 | glute-bridge | drive | 504 | 0.0129 | 0.0054 | 0.9 | 0.7 | 0 | 3 | 0.211 | 0.205 |
| dr-glute-bridges-9 | glute-bridge | drive | 189 | 0.0072 | 0.0031 | 0.5 | 0.5 | 0 | 10 | 0.113 | 0.101 |
| dr-lunges-1 | forward-lunge | drive | 439 | 0.0064 | 0.0030 | 0.2 | 0.2 | 0 | 13 | 0.053 | 0.054 |
| dr-lunges-10 | forward-lunge | drive | 114 | 0.1144 | 0.0954 | 17.7 | 15.6 | 0 | 3 | 0.452 | 0.452 |
| dr-lunges-11 | forward-lunge | drive | 227 | 0.0102 | 0.0061 | 0.0 | 0.0 | 0 | 7 | 0.116 | 0.116 |
| dr-lunges-12 | forward-lunge | drive | 310 | 0.0247 | 0.0191 | 1.3 | 1.3 | 0 | 7 | 0.090 | 0.093 |
| dr-lunges-13 | forward-lunge | drive | 449 | 0.0431 | 0.0403 | 1.3 | 0.9 | 0 | 7 | 0.072 | 0.072 |
| dr-lunges-2 | forward-lunge | drive | 294 | 0.0176 | 0.0129 | 0.3 | 0.3 | 0 | 7 | 0.109 | 0.110 |
| dr-lunges-3 | forward-lunge | drive | 48 | 0.1490 | 0.1265 | 0.0 | 0.0 | 0 | 3 | 0.268 | 0.298 |
| dr-lunges-4 | forward-lunge | drive | 169 | 0.0229 | 0.0200 | 0.6 | 0.6 | 0 | 3 | 0.152 | 0.151 |
| dr-lunges-5 | forward-lunge | drive | 187 | 0.0221 | 0.0200 | 0.0 | 0.0 | 0 | 3 | 0.102 | 0.103 |
| dr-lunges-6 | forward-lunge | drive | 150 | 0.0202 | 0.0121 | 10.9 | 8.8 | 0 | 3 | 0.085 | 0.085 |
| dr-lunges-7 | forward-lunge | drive | 182 | 0.0147 | 0.0121 | 0.0 | 0.0 | 0 | 10 | 0.066 | 0.067 |
| dr-lunges-8 | forward-lunge | drive | 298 | 0.0141 | 0.0100 | 0.7 | 0.7 | 0 | 10 | 0.071 | 0.071 |
| dr-lunges-9 | forward-lunge | drive | 345 | 0.0066 | 0.0029 | 0.0 | 0.0 | 67 | 30 | 0.183 | 0.185 |
| dr-neck-lateral-flexion-1 | neck-side-bend | drive | 503 | 0.0024 | 0.0007 | 0.0 | 0.0 | 0 | 13 | 0.115 | 0.116 |
| dr-neck-lateral-flexion-2 | neck-side-bend | drive | 232 | 0.0074 | 0.0021 | 0.0 | 0.0 | 0 | 3 | 1.280 | 1.279 |
| dr-neck-lateral-flexion-3 | neck-side-bend | drive | 230 | 0.0351 | 0.0128 | 10.6 | 4.4 | 0 | 3 | 0.195 | 0.180 |
| dr-neck-lateral-flexion-4 | neck-side-bend | drive | 911 | 0.0024 | 0.0007 | 0.0 | 0.0 | 0 | 3 | 0.184 | 0.199 |
| dr-neck-lateral-flexion-5 | neck-side-bend | drive | 449 | 0.0022 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.044 | 0.041 |
| dr-neck-rotation-1 | neck-rotation | drive | 229 | 0.0052 | 0.0014 | 0.0 | 0.0 | 0 | 17 | 0.051 | 0.053 |
| dr-neck-rotation-10 | neck-rotation | drive | 164 | 0.0228 | 0.0156 | 3.8 | 0.0 | 0 | 3 | 0.553 | 0.492 |
| dr-neck-rotation-11 | neck-rotation | drive | 202 | 0.0044 | 0.0014 | 0.0 | 0.0 | 0 | 3 | 0.122 | 0.123 |
| dr-neck-rotation-2 | neck-rotation | drive | 585 | 0.0032 | 0.0009 | 0.0 | 0.0 | 0 | 10 | 0.060 | 0.060 |
| dr-neck-rotation-3 | neck-rotation | drive | 288 | 0.0141 | 0.0062 | 0.0 | 0.0 | 0 | 7 | 0.266 | 0.256 |
| dr-neck-rotation-4 | neck-rotation | drive | 143 | 0.0180 | 0.0092 | 0.7 | 0.0 | 0 | 3 | 0.228 | 0.111 |
| dr-neck-rotation-5 | neck-rotation | drive | 330 | 0.0060 | 0.0024 | 1.8 | 0.6 | 0 | 3 | 0.089 | 0.091 |
| dr-neck-rotation-6 | neck-rotation | drive | 325 | 0.0062 | 0.0020 | 0.0 | 0.0 | 0 | 7 | 0.045 | 0.038 |
| dr-neck-rotation-7 | neck-rotation | drive | 226 | 0.0073 | 0.0036 | 0.0 | 0.0 | – | – | 0.043 | NaN |
| dr-neck-rotation-8 | neck-rotation | drive | 239 | 0.0069 | 0.0029 | 0.0 | 0.0 | 0 | 3 | 0.101 | 0.109 |
| dr-neck-rotation-9 | neck-rotation | drive | 516 | 0.0050 | 0.0021 | 0.0 | 0.0 | 0 | 3 | 0.173 | 0.158 |
| dr-shoulder-abduction-1 | shoulder-abduction | drive | 248 | 0.0025 | 0.0008 | 0.0 | 0.0 | 0 | 7 | 0.030 | 0.030 |
| dr-shoulder-abduction-2 | shoulder-abduction | drive | 593 | 0.0028 | 0.0008 | 0.0 | 0.0 | 0 | 7 | 0.105 | 0.104 |
| dr-shoulder-abduction-3 | shoulder-abduction | drive | 819 | 0.0021 | 0.0007 | 0.0 | 0.0 | 0 | 3 | 0.053 | 0.052 |
| dr-shoulder-abduction-4 | shoulder-abduction | drive | 90 | 0.0073 | 0.0021 | 12.6 | 9.2 | 0 | 3 | 0.116 | 0.123 |
| dr-shoulder-abduction-5 | shoulder-abduction | drive | 240 | 0.0031 | 0.0009 | 0.4 | 0.4 | 0 | 10 | 0.138 | 0.138 |
| dr-shoulder-abduction-6 | shoulder-abduction | drive | 208 | 0.0022 | 0.0006 | 0.0 | 0.0 | 0 | 13 | 0.030 | 0.030 |
| dr-shoulder-flexion-1 | shoulder-flexion | drive | 513 | 0.0036 | 0.0011 | 0.0 | 0.0 | 0 | 3 | 0.195 | 0.193 |
| dr-shoulder-flexion-2 | shoulder-flexion | drive | 833 | 0.0031 | 0.0009 | 0.0 | 0.0 | 0 | 3 | 0.197 | 0.197 |
| dr-shoulder-flexion-3 | shoulder-flexion | drive | 827 | 0.0035 | 0.0010 | 0.1 | 0.1 | 0 | 3 | 0.104 | 0.069 |
| dr-shoulder-flexion-4 | shoulder-flexion | drive | 669 | 0.0056 | 0.0019 | 1.1 | 0.9 | 0 | 3 | 0.057 | 0.056 |
| dr-shoulder-flexion-5 | shoulder-flexion | drive | 242 | 0.0036 | 0.0012 | 0.0 | 0.0 | 0 | 7 | 0.086 | 0.086 |
| dr-squat-1 | squat | drive | 156 | 0.0132 | 0.0072 | 2.0 | 2.0 | 0 | 13 | 0.072 | 0.074 |
| dr-squat-10 | squat | drive | 199 | 0.0471 | 0.0396 | 0.0 | 0.0 | 0 | 3 | 0.251 | 0.243 |
| dr-squat-11 | squat | drive | 313 | 0.0142 | 0.0104 | 0.0 | 0.0 | 0 | 10 | 0.126 | 0.127 |
| dr-squat-12 | squat | drive | 440 | 0.0088 | 0.0036 | 0.0 | 0.0 | 0 | 13 | 0.103 | 0.103 |
| dr-squat-13 | squat | drive | 420 | 0.0086 | 0.0043 | 0.0 | 0.0 | 0 | 10 | 0.391 | 0.390 |
| dr-squat-2 | squat | drive | 408 | 0.0060 | 0.0023 | 0.2 | 0.0 | 0 | 20 | 0.144 | 0.142 |
| dr-squat-3 | squat | drive | 178 | 0.0326 | 0.0203 | 1.1 | 0.6 | 0 | 10 | 0.178 | 0.182 |
| dr-squat-4 | squat | drive | 246 | 0.0093 | 0.0054 | 0.0 | 0.0 | 0 | 13 | 0.151 | 0.151 |
| dr-squat-5 | squat | drive | 362 | 0.0119 | 0.0071 | 0.0 | 0.0 | 0 | 20 | 0.174 | 0.173 |
| dr-squat-6 | squat | drive | 161 | 0.0900 | 0.0794 | 1.4 | 1.4 | 0 | 3 | 0.151 | 0.152 |
| dr-squat-7 | squat | drive | 127 | 0.0776 | 0.0746 | 0.0 | 0.0 | 0 | 3 | 0.107 | 0.104 |
| dr-squat-8 | squat | drive | 203 | 0.0267 | 0.0189 | 0.0 | 0.0 | 0 | 3 | 0.046 | 0.053 |
| dr-squat-9 | squat | drive | 187 | 0.0210 | 0.0157 | 0.5 | 0.0 | 0 | 7 | 0.158 | 0.158 |
