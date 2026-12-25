# Skeleton stability (recorded video)

Raw = selected single-pose MediaPipe image landmarks after PoseIntegrity; drawn = current DisplaySmoother. The same distal display limit applies to every variant. Missing frames break metric windows. This is not a full camera replay (no multi-person selection or optional verification). Torso-length units. Separate from counting accuracy and capture-to-render latency.

Clips 89. Median jitter raw 0.0106 -> drawn 0.0059; frames with a limb spike raw 0.0% -> drawn 0.0% (median per clip); smoothing delay while moving: median 0 ms (whole frames), 3 ms (sub-frame); limb-length CV raw 0.119 -> drawn 0.118.

| clip | exercise | kind | frames | jitter raw | jitter drawn | spike frames raw % | drawn % | drawn delay ms | sub-frame delay ms | limb CV raw | limb CV drawn |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dr-bicep-curls-1 | elbow-flexion | drive | 935 | 0.0116 | 0.0067 | 0.4 | 0.2 | 0 | 3 | 0.701 | 0.691 |
| dr-bicep-curls-10 | elbow-flexion | drive | 99 | 0.0415 | 0.0284 | 1.4 | 0.0 | 0 | 3 | 0.399 | 0.388 |
| dr-bicep-curls-2 | elbow-flexion | drive | 101 | 0.0220 | 0.0117 | 6.1 | 4.1 | 0 | 3 | 0.110 | 0.111 |
| dr-bicep-curls-3 | elbow-flexion | drive | 178 | 0.0093 | 0.0036 | 0.0 | 0.0 | 0 | 20 | 0.044 | 0.048 |
| dr-bicep-curls-4 | elbow-flexion | drive | 216 | 0.0302 | 0.0276 | 0.0 | 0.0 | 0 | 3 | 0.264 | 0.214 |
| dr-bicep-curls-5 | elbow-flexion | drive | 150 | 0.0106 | 0.0060 | 1.4 | 1.4 | 0 | 3 | 0.045 | 0.046 |
| dr-bicep-curls-6 | elbow-flexion | drive | 150 | 0.0094 | 0.0038 | 0.7 | 0.7 | 0 | 3 | 0.052 | 0.049 |
| dr-bicep-curls-7 | elbow-flexion | drive | 105 | 0.0219 | 0.0168 | 0.0 | 0.0 | 0 | 3 | 0.106 | NaN |
| dr-bicep-curls-8 | elbow-flexion | drive | 288 | 0.0080 | 0.0039 | 0.0 | 0.0 | 0 | 3 | 0.056 | 0.055 |
| dr-bicep-curls-9 | elbow-flexion | drive | 293 | 0.0039 | 0.0017 | 0.0 | 0.0 | 0 | 13 | 0.049 | 0.049 |
| dr-calf-raises-1 | calf-raise | drive | 50 | 0.2219 | 0.1882 | 5.9 | 5.9 | 0 | 3 | 0.329 | 0.320 |
| dr-calf-raises-10 | calf-raise | drive | 248 | 0.0545 | 0.0298 | 4.7 | 4.7 | 0 | 7 | 0.460 | 0.454 |
| dr-calf-raises-11 | calf-raise | drive | 118 | 0.0159 | 0.0111 | 0.0 | 0.0 | 0 | 10 | 0.050 | 0.052 |
| dr-calf-raises-12 | calf-raise | drive | 641 | 0.0292 | 0.0203 | 2.5 | 2.8 | 0 | 3 | 0.368 | 0.368 |
| dr-calf-raises-13 | calf-raise | drive | 174 | 0.1049 | 0.0909 | 6.8 | 5.3 | 0 | 3 | 0.344 | 0.340 |
| dr-calf-raises-14 | calf-raise | drive | 461 | 0.1604 | 0.1362 | 8.7 | 6.5 | 0 | 3 | 0.283 | 0.283 |
| dr-calf-raises-2 | calf-raise | drive | 102 | 0.3580 | 0.3268 | 4.5 | 4.5 | 0 | 3 | 0.761 | 0.774 |
| dr-calf-raises-3 | calf-raise | drive | 117 | 0.1056 | 0.0836 | 3.7 | 1.9 | 0 | 3 | 0.681 | 0.669 |
| dr-calf-raises-4 | calf-raise | drive | 150 | 0.0148 | 0.0088 | 0.0 | 0.0 | 0 | 7 | 0.131 | 0.133 |
| dr-calf-raises-5 | calf-raise | drive | 93 | 0.1480 | 0.1264 | 4.8 | 1.6 | 0 | 3 | 0.333 | 0.355 |
| dr-calf-raises-6 | calf-raise | drive | 62 | 0.5400 | 0.5408 | 17.9 | 17.9 | 0 | 3 | 0.623 | 0.696 |
| dr-calf-raises-7 | calf-raise | drive | 168 | 0.0961 | 0.0853 | 3.8 | 2.8 | 0 | 3 | 0.638 | 0.633 |
| dr-calf-raises-8 | calf-raise | drive | 250 | 0.0103 | 0.0059 | 0.8 | 0.8 | 0 | 7 | 0.093 | 0.093 |
| dr-calf-raises-9 | calf-raise | drive | 256 | 0.2754 | 0.2756 | 4.4 | 1.7 | 0 | 3 | 1.020 | 0.899 |
| dr-glute-bridges-1.crdownload | glute-bridge | drive | 277 | 0.0069 | 0.0026 | 0.0 | 0.0 | 0 | 7 | 0.109 | 0.107 |
| dr-glute-bridges-1 | glute-bridge | drive | 192 | 0.0157 | 0.0079 | 0.5 | 0.5 | 0 | 7 | 0.124 | 0.125 |
| dr-glute-bridges-10 | glute-bridge | drive | 596 | 0.0021 | 0.0007 | 0.0 | 0.0 | 0 | 3 | 0.038 | 0.038 |
| dr-glute-bridges-11 | glute-bridge | drive | 910 | 0.0046 | 0.0014 | 0.2 | 0.1 | 0 | 7 | 0.084 | 0.085 |
| dr-glute-bridges-2.crdownload | glute-bridge | drive | 208 | 0.0170 | 0.0120 | 1.0 | 1.0 | 0 | 3 | 0.119 | 0.119 |
| dr-glute-bridges-2 | glute-bridge | drive | 107 | 0.0029 | 0.0010 | 0.0 | 0.0 | 0 | 17 | 0.029 | 0.029 |
| dr-glute-bridges-3 | glute-bridge | drive | 325 | 0.0048 | 0.0017 | 0.0 | 0.0 | 0 | 13 | 0.027 | 0.026 |
| dr-glute-bridges-4 | glute-bridge | drive | 302 | 0.0069 | 0.0025 | 0.0 | 0.0 | 0 | 23 | 0.049 | 0.047 |
| dr-glute-bridges-5 | glute-bridge | drive | 179 | 0.0115 | 0.0042 | 0.0 | 0.0 | 0 | 30 | 0.048 | 0.047 |
| dr-glute-bridges-6 | glute-bridge | drive | 100 | 0.0051 | 0.0022 | 0.0 | 0.0 | 0 | 17 | 0.033 | 0.034 |
| dr-glute-bridges-7 | glute-bridge | drive | 559 | 0.0036 | 0.0010 | 0.0 | 0.0 | 0 | 10 | 0.069 | 0.069 |
| dr-glute-bridges-8 | glute-bridge | drive | 484 | 0.0126 | 0.0051 | 0.7 | 0.0 | 0 | 3 | 0.185 | 0.154 |
| dr-glute-bridges-9 | glute-bridge | drive | 189 | 0.0063 | 0.0027 | 1.1 | 1.1 | 0 | 7 | 0.137 | 0.098 |
| dr-lunges-1 | forward-lunge | drive | 439 | 0.0061 | 0.0029 | 0.0 | 0.0 | 0 | 17 | 0.053 | 0.053 |
| dr-lunges-10 | forward-lunge | drive | 123 | 0.1360 | 0.1119 | 17.1 | 17.9 | 0 | 3 | 0.527 | 0.532 |
| dr-lunges-11 | forward-lunge | drive | 227 | 0.0099 | 0.0060 | 3.1 | 2.7 | 0 | 7 | 0.121 | 0.121 |
| dr-lunges-12 | forward-lunge | drive | 310 | 0.0248 | 0.0193 | 1.3 | 1.3 | 0 | 7 | 0.096 | 0.099 |
| dr-lunges-13 | forward-lunge | drive | 449 | 0.0431 | 0.0391 | 1.3 | 1.3 | 0 | 7 | 0.074 | 0.075 |
| dr-lunges-2 | forward-lunge | drive | 294 | 0.0176 | 0.0130 | 0.3 | 0.3 | 0 | 7 | 0.109 | 0.111 |
| dr-lunges-4 | forward-lunge | drive | 179 | 0.0226 | 0.0201 | 0.6 | 0.0 | 0 | 3 | 0.144 | 0.144 |
| dr-lunges-5 | forward-lunge | drive | 187 | 0.0219 | 0.0203 | 0.5 | 0.5 | 0 | 3 | 0.111 | 0.112 |
| dr-lunges-6 | forward-lunge | drive | 150 | 0.0200 | 0.0120 | 10.2 | 8.8 | 0 | 3 | 0.101 | 0.099 |
| dr-lunges-7 | forward-lunge | drive | 182 | 0.0146 | 0.0121 | 0.0 | 0.0 | 0 | 10 | 0.066 | 0.067 |
| dr-lunges-8 | forward-lunge | drive | 298 | 0.0147 | 0.0100 | 1.0 | 0.7 | 0 | 10 | 0.071 | 0.071 |
| dr-lunges-9 | forward-lunge | drive | 345 | 0.0064 | 0.0030 | 0.0 | 0.0 | 67 | 30 | 0.190 | 0.192 |
| dr-neck-lateral-flexion-1 | neck-side-bend | drive | 503 | 0.0022 | 0.0006 | 0.0 | 0.0 | 0 | 13 | 0.111 | 0.112 |
| dr-neck-lateral-flexion-2 | neck-side-bend | drive | 232 | 0.0072 | 0.0018 | 0.0 | 0.0 | 0 | 3 | 1.298 | 1.297 |
| dr-neck-lateral-flexion-3 | neck-side-bend | drive | 230 | 0.0307 | 0.0112 | 11.5 | 5.3 | 0 | 3 | 0.154 | 0.137 |
| dr-neck-lateral-flexion-4 | neck-side-bend | drive | 911 | 0.0024 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.189 | 0.205 |
| dr-neck-lateral-flexion-5 | neck-side-bend | drive | 448 | 0.0029 | 0.0008 | 0.2 | 0.0 | 0 | 3 | 0.074 | 0.064 |
| dr-neck-rotation-1 | neck-rotation | drive | 229 | 0.0050 | 0.0014 | 0.0 | 0.0 | 0 | 13 | 0.047 | 0.046 |
| dr-neck-rotation-10 | neck-rotation | drive | 164 | 0.0261 | 0.0199 | 1.9 | 1.3 | 0 | 3 | 0.527 | 0.476 |
| dr-neck-rotation-11 | neck-rotation | drive | 202 | 0.0050 | 0.0014 | 0.0 | 0.0 | 0 | 3 | 0.126 | 0.127 |
| dr-neck-rotation-2 | neck-rotation | drive | 585 | 0.0025 | 0.0007 | 0.0 | 0.0 | 0 | 10 | 0.061 | 0.061 |
| dr-neck-rotation-3 | neck-rotation | drive | 290 | 0.0133 | 0.0060 | 0.0 | 0.0 | 0 | 7 | 0.242 | 0.243 |
| dr-neck-rotation-4 | neck-rotation | drive | 143 | 0.0194 | 0.0104 | 0.0 | 0.0 | 0 | 3 | 0.241 | 0.196 |
| dr-neck-rotation-5 | neck-rotation | drive | 330 | 0.0055 | 0.0021 | 3.7 | 2.4 | 0 | 3 | 0.108 | 0.111 |
| dr-neck-rotation-6 | neck-rotation | drive | 325 | 0.0051 | 0.0016 | 0.0 | 0.0 | 0 | – | 0.085 | 0.091 |
| dr-neck-rotation-7 | neck-rotation | drive | 226 | 0.0060 | 0.0032 | 0.0 | 0.0 | – | – | 0.041 | NaN |
| dr-neck-rotation-8 | neck-rotation | drive | 239 | 0.0068 | 0.0029 | 0.0 | 0.0 | 0 | 3 | 0.108 | 0.120 |
| dr-neck-rotation-9 | neck-rotation | drive | 516 | 0.0043 | 0.0019 | 0.0 | 0.0 | 0 | 3 | 0.175 | 0.163 |
| dr-shoulder-abduction-1 | shoulder-abduction | drive | 248 | 0.0022 | 0.0007 | 0.0 | 0.0 | 0 | 7 | 0.030 | 0.030 |
| dr-shoulder-abduction-2 | shoulder-abduction | drive | 593 | 0.0022 | 0.0006 | 0.0 | 0.0 | 0 | 7 | 0.105 | 0.105 |
| dr-shoulder-abduction-3 | shoulder-abduction | drive | 819 | 0.0018 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.058 | 0.056 |
| dr-shoulder-abduction-4 | shoulder-abduction | drive | 90 | 0.0065 | 0.0019 | 12.6 | 11.5 | 0 | 3 | 0.135 | 0.140 |
| dr-shoulder-abduction-5 | shoulder-abduction | drive | 238 | 0.0043 | 0.0012 | 0.0 | 0.0 | 0 | 7 | 0.091 | 0.094 |
| dr-shoulder-abduction-6 | shoulder-abduction | drive | 204 | 0.0018 | 0.0005 | 0.0 | 0.0 | 0 | 10 | 0.026 | 0.026 |
| dr-shoulder-flexion-1 | shoulder-flexion | drive | 513 | 0.0033 | 0.0010 | 0.0 | 0.0 | 0 | 3 | 0.193 | 0.192 |
| dr-shoulder-flexion-2 | shoulder-flexion | drive | 833 | 0.0026 | 0.0007 | 0.0 | 0.0 | 0 | 3 | 0.193 | 0.193 |
| dr-shoulder-flexion-3 | shoulder-flexion | drive | 827 | 0.0031 | 0.0009 | 0.0 | 0.0 | 0 | 3 | 0.090 | 0.077 |
| dr-shoulder-flexion-4 | shoulder-flexion | drive | 668 | 0.0052 | 0.0018 | 0.3 | 0.5 | 0 | 7 | 0.056 | 0.055 |
| dr-shoulder-flexion-5 | shoulder-flexion | drive | 242 | 0.0035 | 0.0011 | 0.0 | 0.0 | 0 | 7 | 0.088 | 0.087 |
| dr-squat-1 | squat | drive | 156 | 0.0133 | 0.0077 | 3.9 | 3.3 | 0 | 13 | 0.079 | 0.081 |
| dr-squat-10 | squat | drive | 196 | 0.0454 | 0.0388 | 0.0 | 0.0 | 0 | 3 | 0.241 | 0.243 |
| dr-squat-11 | squat | drive | 313 | 0.0136 | 0.0103 | 0.0 | 0.0 | 0 | 10 | 0.138 | 0.139 |
| dr-squat-12 | squat | drive | 440 | 0.0070 | 0.0029 | 0.0 | 0.0 | 0 | 13 | 0.106 | 0.106 |
| dr-squat-13 | squat | drive | 420 | 0.0071 | 0.0036 | 0.0 | 0.0 | 0 | 10 | 0.405 | 0.404 |
| dr-squat-2 | squat | drive | 408 | 0.0059 | 0.0024 | 0.0 | 0.0 | 0 | 20 | 0.134 | 0.132 |
| dr-squat-3 | squat | drive | 178 | 0.0327 | 0.0205 | 0.0 | 0.0 | 0 | 7 | 0.184 | 0.186 |
| dr-squat-4 | squat | drive | 246 | 0.0095 | 0.0055 | 0.0 | 0.0 | 0 | 13 | 0.152 | 0.153 |
| dr-squat-5 | squat | drive | 362 | 0.0117 | 0.0070 | 0.0 | 0.0 | 0 | 20 | 0.180 | 0.180 |
| dr-squat-6 | squat | drive | 159 | 0.0872 | 0.0783 | 1.5 | 1.5 | 0 | 3 | 0.212 | 0.213 |
| dr-squat-7 | squat | drive | 127 | 0.0793 | 0.0751 | 0.0 | 0.0 | 0 | 3 | 0.122 | 0.118 |
| dr-squat-8 | squat | drive | 203 | 0.0272 | 0.0183 | 0.0 | 0.0 | 0 | 3 | 0.047 | 0.055 |
| dr-squat-9 | squat | drive | 187 | 0.0206 | 0.0158 | 1.6 | 1.1 | 0 | 7 | 0.160 | 0.160 |
