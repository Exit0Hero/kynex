# Skeleton stability (recorded video)

Raw = selected single-pose MediaPipe image landmarks after PoseIntegrity; drawn = current DisplaySmoother. The same distal display limit applies to every variant. Missing frames break metric windows. This is not a full camera replay (no multi-person selection or optional verification). Torso-length units. Separate from counting accuracy and capture-to-render latency.

Clips 90. Median jitter raw 0.0094 -> drawn 0.0045; frames with a limb spike raw 0.0% -> drawn 0.0% (median per clip); smoothing delay while moving: median 0 ms (whole frames), 3 ms (sub-frame); limb-length CV raw 0.104 -> drawn 0.103.

| clip | exercise | kind | frames | jitter raw | jitter drawn | spike frames raw % | drawn % | drawn delay ms | sub-frame delay ms | limb CV raw | limb CV drawn |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dr-bicep-curls-1 | elbow-flexion | drive | 1060 | 0.0094 | 0.0045 | 0.7 | 0.5 | 0 | 3 | 0.525 | 0.521 |
| dr-bicep-curls-10 | elbow-flexion | drive | 193 | 0.0762 | 0.0547 | 6.9 | 4.6 | 0 | 3 | 0.824 | 0.716 |
| dr-bicep-curls-2 | elbow-flexion | drive | 102 | 0.0151 | 0.0074 | 4.0 | 2.0 | 0 | 3 | 0.110 | 0.109 |
| dr-bicep-curls-3 | elbow-flexion | drive | 178 | 0.0046 | 0.0017 | 0.0 | 0.0 | 0 | 13 | 0.049 | 0.053 |
| dr-bicep-curls-4 | elbow-flexion | drive | 235 | 0.0443 | 0.0366 | 0.9 | 0.0 | 0 | 3 | 0.157 | 0.158 |
| dr-bicep-curls-5 | elbow-flexion | drive | 150 | 0.0120 | 0.0074 | 0.0 | 0.0 | 0 | 3 | 0.047 | 0.047 |
| dr-bicep-curls-6 | elbow-flexion | drive | 150 | 0.0069 | 0.0028 | 0.0 | 0.0 | 0 | 7 | 0.047 | 0.045 |
| dr-bicep-curls-7 | elbow-flexion | drive | 105 | 0.0173 | 0.0136 | 1.0 | 0.0 | 0 | 3 | 0.424 | NaN |
| dr-bicep-curls-8 | elbow-flexion | drive | 288 | 0.0078 | 0.0038 | 0.0 | 0.0 | 0 | 7 | 0.030 | 0.046 |
| dr-bicep-curls-9 | elbow-flexion | drive | 293 | 0.0034 | 0.0015 | 0.0 | 0.0 | 0 | 10 | 0.029 | 0.027 |
| dr-calf-raises-1.crdownload | calf-raise | drive | 43 | 0.0772 | 0.0650 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-calf-raises-10 | calf-raise | drive | 332 | 0.1285 | 0.0850 | 6.3 | 3.9 | 0 | 7 | 0.266 | 0.271 |
| dr-calf-raises-11 | calf-raise | drive | 118 | 0.0171 | 0.0126 | 0.0 | 0.0 | 0 | 7 | 0.072 | 0.081 |
| dr-calf-raises-12 | calf-raise | drive | 734 | 0.0300 | 0.0208 | 3.5 | 2.5 | 0 | 3 | 0.344 | 0.346 |
| dr-calf-raises-13 | calf-raise | drive | 176 | 0.1532 | 0.1324 | 2.7 | 2.0 | 0 | 3 | 0.384 | 0.359 |
| dr-calf-raises-14 | calf-raise | drive | 669 | 0.1278 | 0.1053 | 11.6 | 10.9 | 0 | 3 | 0.380 | 0.382 |
| dr-calf-raises-2 | calf-raise | drive | 156 | 0.3442 | 0.3190 | 20.0 | 18.7 | 0 | 3 | 0.625 | 0.621 |
| dr-calf-raises-3 | calf-raise | drive | 253 | 0.1150 | 0.0917 | 4.4 | 4.0 | 0 | 3 | 0.320 | 0.320 |
| dr-calf-raises-4 | calf-raise | drive | 150 | 0.0149 | 0.0084 | 0.0 | 0.0 | 0 | 7 | 0.130 | 0.133 |
| dr-calf-raises-5 | calf-raise | drive | 144 | 0.1509 | 0.1344 | 0.0 | 0.0 | 0 | 3 | 0.418 | NaN |
| dr-calf-raises-6 | calf-raise | drive | 60 | 0.2227 | 0.2214 | 3.1 | 0.0 | 0 | 3 | 0.738 | 0.885 |
| dr-calf-raises-7 | calf-raise | drive | 225 | 0.1614 | 0.1387 | 2.7 | 2.7 | 0 | 3 | 0.784 | 0.772 |
| dr-calf-raises-8 | calf-raise | drive | 250 | 0.0091 | 0.0051 | 0.0 | 0.0 | 0 | 7 | 0.090 | 0.090 |
| dr-calf-raises-9 | calf-raise | drive | 153 | 0.1510 | 0.1585 | 2.3 | 2.3 | 0 | 3 | 1.493 | 1.501 |
| dr-glute-bridges-1.crdownload | glute-bridge | drive | 277 | 0.0071 | 0.0030 | 0.0 | 0.0 | 0 | 7 | 0.068 | 0.068 |
| dr-glute-bridges-1 | glute-bridge | drive | 192 | 0.0111 | 0.0047 | 0.0 | 0.0 | 0 | 23 | 0.104 | 0.105 |
| dr-glute-bridges-10 | glute-bridge | drive | 603 | 0.0014 | 0.0005 | 0.0 | 0.0 | 0 | 3 | 0.043 | 0.043 |
| dr-glute-bridges-11 | glute-bridge | drive | 911 | 0.0033 | 0.0010 | 0.2 | 0.1 | 0 | 3 | 0.068 | 0.068 |
| dr-glute-bridges-2.crdownload | glute-bridge | drive | 208 | 0.0144 | 0.0090 | 0.0 | 0.0 | 0 | 3 | 0.242 | 0.239 |
| dr-glute-bridges-2 | glute-bridge | drive | 107 | 0.0029 | 0.0010 | 0.0 | 0.0 | 0 | 20 | 0.024 | 0.026 |
| dr-glute-bridges-3 | glute-bridge | drive | 325 | 0.0058 | 0.0019 | 0.6 | 0.3 | 0 | 13 | 0.035 | 0.034 |
| dr-glute-bridges-4 | glute-bridge | drive | 302 | 0.0053 | 0.0018 | 0.0 | 0.0 | 67 | 34 | 0.053 | 0.053 |
| dr-glute-bridges-5 | glute-bridge | drive | 179 | 0.0110 | 0.0042 | 0.0 | 0.0 | 67 | 30 | 0.044 | 0.044 |
| dr-glute-bridges-6 | glute-bridge | drive | 100 | 0.0052 | 0.0022 | 0.0 | 0.0 | 0 | 13 | 0.036 | 0.038 |
| dr-glute-bridges-7 | glute-bridge | drive | 559 | 0.0026 | 0.0007 | 0.0 | 0.0 | 0 | 7 | 0.036 | 0.036 |
| dr-glute-bridges-8 | glute-bridge | drive | 454 | 0.0103 | 0.0040 | 1.2 | 0.5 | 0 | 3 | 0.133 | 0.125 |
| dr-glute-bridges-9 | glute-bridge | drive | 189 | 0.0053 | 0.0023 | 0.5 | 0.0 | 0 | 7 | 0.038 | 0.038 |
| dr-lunges-1 | forward-lunge | drive | 439 | 0.0046 | 0.0023 | 0.0 | 0.0 | 0 | 17 | 0.050 | 0.049 |
| dr-lunges-10 | forward-lunge | drive | 123 | 0.4284 | 0.3660 | 8.8 | 7.0 | 0 | 3 | 0.713 | 0.724 |
| dr-lunges-11 | forward-lunge | drive | 227 | 0.0098 | 0.0064 | 0.4 | 0.9 | 0 | 7 | 1.074 | 1.072 |
| dr-lunges-12 | forward-lunge | drive | 310 | 0.0223 | 0.0172 | 2.0 | 2.0 | 0 | 7 | 0.101 | 0.100 |
| dr-lunges-13 | forward-lunge | drive | 449 | 0.0430 | 0.0397 | 2.7 | 3.1 | 0 | 3 | 0.081 | 0.081 |
| dr-lunges-2 | forward-lunge | drive | 294 | 0.0185 | 0.0141 | 1.7 | 1.7 | 0 | 7 | 0.124 | 0.124 |
| dr-lunges-3 | forward-lunge | drive | 120 | 0.1356 | 0.1190 | 6.4 | 3.7 | 0 | 3 | 0.491 | 0.493 |
| dr-lunges-4 | forward-lunge | drive | 108 | 0.0238 | 0.0204 | 1.2 | 0.0 | 0 | 3 | 0.333 | 0.302 |
| dr-lunges-5 | forward-lunge | drive | 187 | 0.0188 | 0.0167 | 0.0 | 0.0 | 0 | 3 | 0.113 | 0.113 |
| dr-lunges-6 | forward-lunge | drive | 150 | 0.0199 | 0.0124 | 13.6 | 13.6 | 0 | 3 | 0.100 | 0.100 |
| dr-lunges-7 | forward-lunge | drive | 182 | 0.0121 | 0.0103 | 0.0 | 0.0 | 0 | 10 | 0.070 | 0.070 |
| dr-lunges-8 | forward-lunge | drive | 298 | 0.0136 | 0.0093 | 0.3 | 0.3 | 0 | 10 | 0.080 | 0.081 |
| dr-lunges-9 | forward-lunge | drive | 345 | 0.0056 | 0.0026 | 0.0 | 0.0 | 67 | 30 | 0.216 | 0.216 |
| dr-neck-lateral-flexion-1 | neck-side-bend | drive | 503 | 0.0016 | 0.0005 | 0.0 | 0.0 | 0 | 10 | 0.127 | 0.128 |
| dr-neck-lateral-flexion-2 | neck-side-bend | drive | 232 | 0.0030 | 0.0010 | 0.0 | 0.0 | 0 | 3 | 1.227 | 1.227 |
| dr-neck-lateral-flexion-3 | neck-side-bend | drive | 230 | 0.0024 | 0.0007 | 0.0 | 0.0 | – | – | 0.025 | 0.023 |
| dr-neck-lateral-flexion-4 | neck-side-bend | drive | 896 | 0.0020 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.211 | 0.200 |
| dr-neck-lateral-flexion-5 | neck-side-bend | drive | 447 | 0.0011 | 0.0003 | 0.2 | 0.2 | 0 | 3 | 0.317 | 0.312 |
| dr-neck-rotation-1 | neck-rotation | drive | 229 | 0.0034 | 0.0010 | 0.0 | 0.0 | – | – | 0.026 | 0.026 |
| dr-neck-rotation-10 | neck-rotation | drive | 165 | 0.0134 | 0.0098 | 0.0 | 0.0 | 0 | 3 | 0.062 | 0.064 |
| dr-neck-rotation-11 | neck-rotation | drive | 202 | 0.0029 | 0.0009 | 0.0 | 0.0 | 0 | 3 | 0.081 | 0.072 |
| dr-neck-rotation-2 | neck-rotation | drive | 585 | 0.0025 | 0.0007 | 0.0 | 0.0 | 0 | 7 | 0.052 | 0.051 |
| dr-neck-rotation-3 | neck-rotation | drive | 297 | 0.0071 | 0.0031 | 0.0 | 0.0 | 0 | 3 | 0.207 | 0.204 |
| dr-neck-rotation-4 | neck-rotation | drive | 143 | 0.0103 | 0.0052 | 0.0 | 0.0 | 0 | 3 | 0.470 | 0.094 |
| dr-neck-rotation-5 | neck-rotation | drive | 330 | 0.0047 | 0.0018 | 0.0 | 0.0 | 0 | 3 | 0.048 | 0.057 |
| dr-neck-rotation-6 | neck-rotation | drive | 325 | 0.0030 | 0.0012 | 0.0 | 0.0 | 0 | 3 | 0.050 | 0.052 |
| dr-neck-rotation-7 | neck-rotation | drive | 226 | 0.0067 | 0.0035 | 0.0 | 0.0 | – | – | 0.054 | NaN |
| dr-neck-rotation-8 | neck-rotation | drive | 239 | 0.0055 | 0.0021 | 0.0 | 0.0 | 0 | 3 | 0.083 | 0.098 |
| dr-neck-rotation-9 | neck-rotation | drive | 516 | 0.0034 | 0.0016 | 0.0 | 0.0 | 0 | 3 | 0.207 | 0.222 |
| dr-shoulder-abduction-1 | shoulder-abduction | drive | 248 | 0.0020 | 0.0007 | 0.0 | 0.0 | 0 | 7 | 0.051 | 0.052 |
| dr-shoulder-abduction-2 | shoulder-abduction | drive | 593 | 0.0019 | 0.0005 | 0.0 | 0.0 | 0 | 7 | 0.084 | 0.084 |
| dr-shoulder-abduction-3 | shoulder-abduction | drive | 819 | 0.0018 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.063 | 0.061 |
| dr-shoulder-abduction-4 | shoulder-abduction | drive | 90 | 0.0052 | 0.0016 | 14.9 | 13.8 | 0 | 3 | 0.165 | 0.162 |
| dr-shoulder-abduction-5 | shoulder-abduction | drive | 240 | 0.0025 | 0.0006 | 0.0 | 0.0 | 0 | 13 | 0.116 | 0.117 |
| dr-shoulder-abduction-6 | shoulder-abduction | drive | 208 | 0.0025 | 0.0007 | 0.0 | 0.0 | 0 | 13 | 0.020 | 0.020 |
| dr-shoulder-flexion-1 | shoulder-flexion | drive | 513 | 0.0033 | 0.0011 | 0.0 | 0.0 | 0 | 3 | 0.184 | 0.184 |
| dr-shoulder-flexion-2 | shoulder-flexion | drive | 833 | 0.0021 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.196 | 0.197 |
| dr-shoulder-flexion-3 | shoulder-flexion | drive | 827 | 0.0024 | 0.0007 | 0.7 | 0.6 | 0 | 3 | 0.075 | 0.074 |
| dr-shoulder-flexion-4 | shoulder-flexion | drive | 669 | 0.0046 | 0.0016 | 0.3 | 0.3 | 0 | 3 | 0.050 | 0.050 |
| dr-shoulder-flexion-5 | shoulder-flexion | drive | 242 | 0.0027 | 0.0010 | 0.0 | 0.0 | 0 | 7 | 0.078 | 0.077 |
| dr-squat-1 | squat | drive | 156 | 0.0113 | 0.0064 | 0.0 | 0.0 | 0 | 13 | 0.080 | 0.079 |
| dr-squat-10 | squat | drive | 214 | 0.0425 | 0.0387 | 0.0 | 0.0 | 0 | 3 | 0.335 | 0.333 |
| dr-squat-11 | squat | drive | 313 | 0.0137 | 0.0100 | 0.3 | 0.3 | 0 | 10 | 0.119 | 0.121 |
| dr-squat-12 | squat | drive | 440 | 0.0069 | 0.0029 | 0.0 | 0.0 | 0 | 17 | 0.091 | 0.091 |
| dr-squat-13 | squat | drive | 420 | 0.0079 | 0.0041 | 0.0 | 0.0 | 0 | 10 | 0.361 | 0.359 |
| dr-squat-2 | squat | drive | 408 | 0.0052 | 0.0021 | 0.2 | 0.2 | 0 | 17 | 0.149 | 0.149 |
| dr-squat-3 | squat | drive | 178 | 0.0242 | 0.0161 | 1.1 | 1.7 | 0 | 10 | 0.131 | 0.133 |
| dr-squat-4 | squat | drive | 246 | 0.0074 | 0.0047 | 0.0 | 0.0 | 0 | 13 | 0.092 | 0.093 |
| dr-squat-5 | squat | drive | 362 | 0.0100 | 0.0062 | 0.0 | 0.0 | 0 | 20 | 0.152 | 0.151 |
| dr-squat-6 | squat | drive | 185 | 0.0760 | 0.0685 | 5.5 | 4.4 | 0 | 3 | 0.255 | 0.256 |
| dr-squat-7 | squat | drive | 127 | 0.0776 | 0.0754 | 2.4 | 1.6 | 0 | 3 | 0.101 | 0.103 |
| dr-squat-8 | squat | drive | 203 | 0.0251 | 0.0180 | 0.0 | 0.0 | 0 | 3 | 0.048 | 0.049 |
| dr-squat-9 | squat | drive | 187 | 0.0177 | 0.0137 | 0.5 | 0.5 | 0 | 7 | 0.172 | 0.173 |
