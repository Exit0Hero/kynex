# Skeleton stability (recorded video)

Raw = selected single-pose MediaPipe image landmarks after PoseIntegrity; drawn = offline per-joint noise-band candidate (NOT active in the app). The same distal display limit applies to every variant. Missing frames break metric windows. This is not a full camera replay (no multi-person selection or optional verification). Torso-length units. Separate from counting accuracy and capture-to-render latency.

Clips 90. Median jitter raw 0.0116 -> drawn 0.0061; frames with a limb spike raw 0.0% -> drawn 0.0% (median per clip); smoothing delay while moving: median 0 ms (whole frames), 7 ms (sub-frame); limb-length CV raw 0.117 -> drawn 0.118.

Noise band wider than the shipped 0.007 on 11.9% of 1451092 axis updates.

| clip | exercise | kind | frames | jitter raw | jitter drawn | spike frames raw % | drawn % | drawn delay ms | sub-frame delay ms | limb CV raw | limb CV drawn |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dr-bicep-curls-1 | elbow-flexion | drive | 956 | 0.0124 | 0.0071 | 0.6 | 0.6 | 0 | 3 | 0.388 | 0.410 |
| dr-bicep-curls-10 | elbow-flexion | drive | 43 | 0.0560 | 0.0465 | 5.6 | 5.6 | 0 | 3 | NaN | NaN |
| dr-bicep-curls-2 | elbow-flexion | drive | 102 | 0.0201 | 0.0108 | 2.0 | 2.0 | 0 | 7 | 0.106 | 0.105 |
| dr-bicep-curls-3 | elbow-flexion | drive | 178 | 0.0094 | 0.0034 | 0.0 | 0.0 | 0 | 23 | 0.045 | 0.048 |
| dr-bicep-curls-4 | elbow-flexion | drive | 212 | 0.0274 | 0.0219 | 1.0 | 0.5 | 0 | 3 | 0.243 | 0.243 |
| dr-bicep-curls-5 | elbow-flexion | drive | 150 | 0.0108 | 0.0073 | 0.0 | 0.0 | 0 | 3 | 0.049 | 0.050 |
| dr-bicep-curls-6 | elbow-flexion | drive | 150 | 0.0088 | 0.0036 | 2.7 | 2.7 | 0 | 3 | 0.048 | 0.048 |
| dr-bicep-curls-7 | elbow-flexion | drive | 103 | 0.0183 | 0.0138 | 0.0 | 0.0 | 0 | 3 | 0.131 | NaN |
| dr-bicep-curls-8 | elbow-flexion | drive | 288 | 0.0090 | 0.0041 | 0.0 | 0.0 | 0 | 7 | NaN | NaN |
| dr-bicep-curls-9 | elbow-flexion | drive | 293 | 0.0041 | 0.0017 | 0.0 | 0.0 | 0 | 13 | 0.043 | 0.043 |
| dr-calf-raises-1 | calf-raise | drive | 57 | 0.2526 | 0.2077 | 12.5 | 6.3 | 0 | 3 | 0.374 | 0.369 |
| dr-calf-raises-10 | calf-raise | drive | 202 | 0.0739 | 0.0433 | 5.3 | 2.0 | 0 | 13 | 0.343 | 0.342 |
| dr-calf-raises-11 | calf-raise | drive | 118 | 0.0150 | 0.0110 | 0.0 | 0.0 | 0 | 10 | 0.044 | 0.046 |
| dr-calf-raises-12 | calf-raise | drive | 663 | 0.0311 | 0.0203 | 3.0 | 2.8 | 0 | 3 | 0.294 | 0.293 |
| dr-calf-raises-13 | calf-raise | drive | 274 | 0.1360 | 0.0973 | 9.9 | 4.3 | 0 | 7 | 0.480 | 0.489 |
| dr-calf-raises-14 | calf-raise | drive | 382 | 0.1841 | 0.1503 | 12.9 | 9.3 | 0 | 7 | 0.314 | 0.311 |
| dr-calf-raises-2 | calf-raise | drive | 136 | 0.2512 | 0.2255 | 5.6 | 5.6 | 0 | 3 | 0.554 | 0.548 |
| dr-calf-raises-3 | calf-raise | drive | 132 | 0.2098 | 0.1584 | 11.3 | 4.2 | 0 | 3 | 0.452 | 0.452 |
| dr-calf-raises-4 | calf-raise | drive | 150 | 0.0190 | 0.0109 | 0.0 | 0.0 | 0 | 7 | 0.155 | 0.156 |
| dr-calf-raises-5 | calf-raise | drive | 114 | 0.1713 | 0.1415 | 5.7 | 5.7 | 0 | 3 | 0.382 | 0.339 |
| dr-calf-raises-6 | calf-raise | drive | 91 | 0.3904 | 0.3645 | 19.0 | 12.1 | 0 | 3 | 0.689 | 0.693 |
| dr-calf-raises-7 | calf-raise | drive | 147 | 0.1430 | 0.1257 | 3.7 | 0.9 | 0 | 3 | 0.479 | 0.491 |
| dr-calf-raises-8 | calf-raise | drive | 250 | 0.0114 | 0.0062 | 1.2 | 1.2 | 0 | 7 | 0.081 | 0.081 |
| dr-calf-raises-9 | calf-raise | drive | 174 | 0.1693 | 0.1529 | 3.1 | 1.6 | 0 | 3 | 1.153 | 1.065 |
| dr-glute-bridges-1.crdownload | glute-bridge | drive | 277 | 0.0080 | 0.0029 | 0.0 | 0.0 | 0 | 7 | 0.115 | 0.114 |
| dr-glute-bridges-1 | glute-bridge | drive | 192 | 0.0190 | 0.0097 | 3.2 | 2.1 | 0 | 13 | 0.170 | 0.170 |
| dr-glute-bridges-10 | glute-bridge | drive | 604 | 0.0019 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.054 | 0.056 |
| dr-glute-bridges-11 | glute-bridge | drive | 911 | 0.0047 | 0.0015 | 0.1 | 0.1 | 0 | 7 | 0.082 | 0.082 |
| dr-glute-bridges-2.crdownload | glute-bridge | drive | 208 | 0.0198 | 0.0128 | 1.5 | 1.5 | 0 | 3 | 0.117 | 0.119 |
| dr-glute-bridges-2 | glute-bridge | drive | 107 | 0.0036 | 0.0013 | 0.0 | 0.0 | 0 | 20 | 0.025 | 0.025 |
| dr-glute-bridges-3 | glute-bridge | drive | 325 | 0.0071 | 0.0024 | 0.0 | 0.0 | 0 | 17 | 0.031 | 0.030 |
| dr-glute-bridges-4 | glute-bridge | drive | 302 | 0.0084 | 0.0028 | 0.0 | 0.0 | 0 | 27 | 0.050 | 0.049 |
| dr-glute-bridges-5 | glute-bridge | drive | 179 | 0.0129 | 0.0047 | 0.0 | 0.0 | 67 | 30 | 0.045 | 0.046 |
| dr-glute-bridges-6 | glute-bridge | drive | 100 | 0.0055 | 0.0023 | 0.0 | 0.0 | 0 | 17 | 0.032 | 0.032 |
| dr-glute-bridges-7 | glute-bridge | drive | 559 | 0.0045 | 0.0013 | 0.0 | 0.0 | 0 | 10 | 0.069 | 0.069 |
| dr-glute-bridges-8 | glute-bridge | drive | 436 | 0.0116 | 0.0048 | 0.5 | 0.5 | 0 | 3 | 0.199 | 0.193 |
| dr-glute-bridges-9 | glute-bridge | drive | 189 | 0.0069 | 0.0029 | 0.0 | 0.0 | 0 | 13 | 0.109 | 0.108 |
| dr-lunges-1 | forward-lunge | drive | 439 | 0.0061 | 0.0029 | 0.2 | 0.2 | 0 | 17 | 0.054 | 0.055 |
| dr-lunges-10 | forward-lunge | drive | 111 | 0.0559 | 0.0416 | 24.5 | 19.4 | 0 | 3 | 1.109 | 1.113 |
| dr-lunges-11 | forward-lunge | drive | 227 | 0.0101 | 0.0061 | 0.4 | 0.4 | 0 | 7 | 0.118 | 0.118 |
| dr-lunges-12 | forward-lunge | drive | 310 | 0.0242 | 0.0187 | 1.6 | 1.3 | 0 | 7 | 0.090 | 0.093 |
| dr-lunges-13 | forward-lunge | drive | 449 | 0.0436 | 0.0391 | 1.3 | 1.3 | 0 | 7 | 0.073 | 0.074 |
| dr-lunges-2 | forward-lunge | drive | 294 | 0.0179 | 0.0136 | 0.3 | 0.3 | 0 | 7 | 0.109 | 0.111 |
| dr-lunges-3 | forward-lunge | drive | 47 | 0.1113 | 0.0889 | 4.3 | 4.3 | 0 | 3 | 0.348 | 0.253 |
| dr-lunges-4 | forward-lunge | drive | 185 | 0.0230 | 0.0197 | 1.1 | 1.1 | 0 | 3 | 0.146 | 0.145 |
| dr-lunges-5 | forward-lunge | drive | 187 | 0.0218 | 0.0197 | 0.0 | 0.0 | 0 | 3 | 0.100 | 0.100 |
| dr-lunges-6 | forward-lunge | drive | 150 | 0.0209 | 0.0129 | 10.9 | 10.2 | 0 | 3 | 0.096 | 0.102 |
| dr-lunges-7 | forward-lunge | drive | 182 | 0.0139 | 0.0119 | 0.0 | 0.0 | 0 | 10 | 0.066 | 0.067 |
| dr-lunges-8 | forward-lunge | drive | 298 | 0.0147 | 0.0102 | 0.3 | 0.3 | 0 | 10 | 0.073 | 0.072 |
| dr-lunges-9 | forward-lunge | drive | 345 | 0.0066 | 0.0029 | 0.0 | 0.0 | 67 | 30 | 0.185 | 0.188 |
| dr-neck-lateral-flexion-1 | neck-side-bend | drive | 503 | 0.0025 | 0.0007 | 0.0 | 0.0 | 0 | 13 | 0.113 | 0.114 |
| dr-neck-lateral-flexion-2 | neck-side-bend | drive | 232 | 0.0077 | 0.0021 | 0.0 | 0.0 | 0 | 3 | 1.276 | 1.276 |
| dr-neck-lateral-flexion-3 | neck-side-bend | drive | 230 | 0.0361 | 0.0126 | 13.7 | 5.3 | 0 | 3 | 0.170 | 0.150 |
| dr-neck-lateral-flexion-4 | neck-side-bend | drive | 912 | 0.0025 | 0.0007 | 0.0 | 0.0 | 0 | 3 | 0.183 | 0.198 |
| dr-neck-lateral-flexion-5 | neck-side-bend | drive | 450 | 0.0021 | 0.0006 | 0.0 | 0.0 | – | – | 0.063 | 0.059 |
| dr-neck-rotation-1 | neck-rotation | drive | 229 | 0.0052 | 0.0015 | 0.0 | 0.0 | 0 | 13 | 0.051 | 0.050 |
| dr-neck-rotation-10 | neck-rotation | drive | 164 | 0.0247 | 0.0179 | 1.3 | 1.3 | 0 | 3 | 0.531 | 0.525 |
| dr-neck-rotation-11 | neck-rotation | drive | 202 | 0.0045 | 0.0013 | 0.0 | 0.0 | 0 | 3 | 0.131 | 0.132 |
| dr-neck-rotation-2 | neck-rotation | drive | 585 | 0.0031 | 0.0009 | 0.0 | 0.0 | 0 | 10 | 0.059 | 0.059 |
| dr-neck-rotation-3 | neck-rotation | drive | 288 | 0.0132 | 0.0059 | 0.0 | 0.0 | 0 | 7 | 0.272 | 0.266 |
| dr-neck-rotation-4 | neck-rotation | drive | 142 | 0.0165 | 0.0073 | 0.7 | 0.0 | 0 | 3 | 0.388 | 0.118 |
| dr-neck-rotation-5 | neck-rotation | drive | 330 | 0.0064 | 0.0024 | 2.8 | 1.8 | 0 | 3 | 0.101 | 0.102 |
| dr-neck-rotation-6 | neck-rotation | drive | 325 | 0.0069 | 0.0021 | 0.0 | 0.0 | 0 | 7 | 0.052 | 0.050 |
| dr-neck-rotation-7 | neck-rotation | drive | 226 | 0.0075 | 0.0039 | 0.0 | 0.0 | – | – | 0.039 | NaN |
| dr-neck-rotation-8 | neck-rotation | drive | 239 | 0.0071 | 0.0033 | 0.0 | 0.0 | 0 | 7 | 0.093 | 0.099 |
| dr-neck-rotation-9 | neck-rotation | drive | 516 | 0.0047 | 0.0021 | 0.0 | 0.0 | 0 | 3 | 0.175 | 0.162 |
| dr-shoulder-abduction-1 | shoulder-abduction | drive | 248 | 0.0024 | 0.0008 | 0.0 | 0.0 | 0 | 7 | 0.029 | 0.030 |
| dr-shoulder-abduction-2 | shoulder-abduction | drive | 594 | 0.0026 | 0.0008 | 0.0 | 0.0 | 0 | 7 | 0.105 | 0.104 |
| dr-shoulder-abduction-3 | shoulder-abduction | drive | 819 | 0.0022 | 0.0007 | 0.0 | 0.0 | 0 | 3 | 0.057 | 0.055 |
| dr-shoulder-abduction-4 | shoulder-abduction | drive | 87 | 0.0072 | 0.0021 | 9.5 | 8.3 | 0 | 7 | 0.121 | 0.127 |
| dr-shoulder-abduction-5 | shoulder-abduction | drive | 240 | 0.0035 | 0.0009 | 0.4 | 0.0 | 0 | 10 | 0.137 | 0.137 |
| dr-shoulder-abduction-6 | shoulder-abduction | drive | 203 | 0.0021 | 0.0005 | 0.0 | 0.0 | 0 | 13 | 0.026 | 0.027 |
| dr-shoulder-flexion-1 | shoulder-flexion | drive | 513 | 0.0035 | 0.0011 | 0.0 | 0.0 | 0 | 3 | 0.193 | 0.192 |
| dr-shoulder-flexion-2 | shoulder-flexion | drive | 833 | 0.0030 | 0.0009 | 0.0 | 0.0 | 0 | 3 | 0.196 | 0.197 |
| dr-shoulder-flexion-3 | shoulder-flexion | drive | 827 | 0.0032 | 0.0010 | 0.1 | 0.1 | 0 | 3 | 0.090 | 0.067 |
| dr-shoulder-flexion-4 | shoulder-flexion | drive | 667 | 0.0057 | 0.0020 | 0.8 | 0.6 | 0 | 3 | 0.056 | 0.055 |
| dr-shoulder-flexion-5 | shoulder-flexion | drive | 243 | 0.0038 | 0.0012 | 0.0 | 0.0 | 0 | 7 | 0.088 | 0.088 |
| dr-squat-1 | squat | drive | 156 | 0.0135 | 0.0078 | 2.0 | 2.0 | 0 | 13 | 0.078 | 0.081 |
| dr-squat-10 | squat | drive | 202 | 0.0463 | 0.0374 | 0.0 | 0.0 | 0 | 7 | 0.234 | 0.232 |
| dr-squat-11 | squat | drive | 313 | 0.0143 | 0.0106 | 0.0 | 0.0 | 0 | 10 | 0.128 | 0.129 |
| dr-squat-12 | squat | drive | 440 | 0.0089 | 0.0036 | 0.0 | 0.0 | 0 | 17 | 0.103 | 0.104 |
| dr-squat-13 | squat | drive | 420 | 0.0089 | 0.0044 | 0.0 | 0.0 | 0 | 10 | 0.389 | 0.389 |
| dr-squat-2 | squat | drive | 408 | 0.0060 | 0.0024 | 0.0 | 0.0 | 0 | 20 | 0.142 | 0.140 |
| dr-squat-3 | squat | drive | 178 | 0.0336 | 0.0204 | 1.1 | 0.0 | 0 | 10 | 0.173 | 0.177 |
| dr-squat-4 | squat | drive | 246 | 0.0094 | 0.0054 | 0.0 | 0.0 | 0 | 13 | 0.151 | 0.151 |
| dr-squat-5 | squat | drive | 362 | 0.0117 | 0.0068 | 0.0 | 0.0 | 0 | 20 | 0.172 | 0.173 |
| dr-squat-6 | squat | drive | 151 | 0.0855 | 0.0717 | 0.8 | 0.8 | 0 | 7 | 0.207 | 0.210 |
| dr-squat-7 | squat | drive | 127 | 0.0777 | 0.0702 | 0.0 | 0.0 | 0 | 3 | 0.111 | 0.111 |
| dr-squat-8 | squat | drive | 203 | 0.0274 | 0.0188 | 0.0 | 0.0 | 0 | 3 | 0.046 | 0.053 |
| dr-squat-9 | squat | drive | 187 | 0.0211 | 0.0157 | 0.5 | 0.5 | 0 | 7 | 0.157 | 0.158 |
