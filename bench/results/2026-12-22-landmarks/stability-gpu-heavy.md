# Skeleton stability (recorded video)

Raw = selected single-pose MediaPipe image landmarks after PoseIntegrity; drawn = current DisplaySmoother. The same distal display limit applies to every variant. Missing frames break metric windows. This is not a full camera replay (no multi-person selection or optional verification). Torso-length units. Separate from counting accuracy and capture-to-render latency.

Clips 90. Median jitter raw 0.0083 -> drawn 0.0041; frames with a limb spike raw 0.0% -> drawn 0.0% (median per clip); smoothing delay while moving: median 0 ms (whole frames), 3 ms (sub-frame); limb-length CV raw 0.091 -> drawn 0.093.

| clip | exercise | kind | frames | jitter raw | jitter drawn | spike frames raw % | drawn % | drawn delay ms | sub-frame delay ms | limb CV raw | limb CV drawn |
|---|---|---|---|---|---|---|---|---|---|---|---|
| dr-bicep-curls-1 | elbow-flexion | drive | 1060 | 0.0079 | 0.0036 | 0.2 | 0.0 | 0 | 3 | 0.372 | 0.372 |
| dr-bicep-curls-10 | elbow-flexion | drive | 193 | 0.0438 | 0.0319 | 0.8 | 0.0 | 0 | 3 | 0.264 | 0.254 |
| dr-bicep-curls-2 | elbow-flexion | drive | 102 | 0.0133 | 0.0065 | 1.0 | 1.0 | 0 | 3 | 0.110 | 0.109 |
| dr-bicep-curls-3 | elbow-flexion | drive | 178 | 0.0045 | 0.0016 | 0.0 | 0.0 | 0 | 13 | 0.049 | 0.053 |
| dr-bicep-curls-4 | elbow-flexion | drive | 235 | 0.0391 | 0.0322 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-bicep-curls-5 | elbow-flexion | drive | 150 | 0.0098 | 0.0060 | 0.0 | 0.0 | 0 | 3 | 0.047 | 0.047 |
| dr-bicep-curls-6 | elbow-flexion | drive | 150 | 0.0062 | 0.0025 | 0.0 | 0.0 | 0 | 3 | 0.053 | 0.052 |
| dr-bicep-curls-7 | elbow-flexion | drive | 105 | 0.0142 | 0.0124 | 0.0 | 0.0 | 0 | 3 | 0.116 | NaN |
| dr-bicep-curls-8 | elbow-flexion | drive | 288 | 0.0072 | 0.0036 | 0.0 | 0.0 | 0 | 7 | NaN | NaN |
| dr-bicep-curls-9 | elbow-flexion | drive | 293 | 0.0034 | 0.0015 | 0.0 | 0.0 | 0 | 10 | 0.029 | 0.027 |
| dr-calf-raises-1.crdownload | calf-raise | drive | 43 | 0.0772 | 0.0650 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-calf-raises-10 | calf-raise | drive | 332 | 0.1064 | 0.0628 | 0.0 | 0.0 | 0 | 10 | 0.180 | 0.178 |
| dr-calf-raises-11 | calf-raise | drive | 118 | 0.0173 | 0.0134 | 0.0 | 0.0 | 0 | 7 | 0.087 | 0.096 |
| dr-calf-raises-12 | calf-raise | drive | 734 | 0.0229 | 0.0162 | 0.7 | 0.6 | 0 | 3 | 0.365 | 0.363 |
| dr-calf-raises-13 | calf-raise | drive | 176 | 0.1295 | 0.1047 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-calf-raises-14 | calf-raise | drive | 669 | 0.1026 | 0.0796 | 4.5 | 5.1 | 0 | 3 | 0.367 | 0.376 |
| dr-calf-raises-2 | calf-raise | drive | 156 | 0.2895 | 0.2681 | 1.3 | 0.0 | 0 | 3 | 0.746 | 0.739 |
| dr-calf-raises-3 | calf-raise | drive | 253 | 0.0984 | 0.0760 | 0.0 | 0.0 | 0 | 3 | 0.233 | 0.233 |
| dr-calf-raises-4 | calf-raise | drive | 150 | 0.0139 | 0.0077 | 0.0 | 0.0 | 0 | 7 | 0.104 | 0.105 |
| dr-calf-raises-5 | calf-raise | drive | 144 | 0.1335 | 0.1201 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-calf-raises-6 | calf-raise | drive | 60 | 0.2153 | 0.2154 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-calf-raises-7 | calf-raise | drive | 225 | 0.1108 | 0.0977 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-calf-raises-8 | calf-raise | drive | 250 | 0.0083 | 0.0045 | 0.0 | 0.0 | 0 | 7 | 0.091 | 0.090 |
| dr-calf-raises-9 | calf-raise | drive | 153 | 0.1516 | 0.1474 | 0.0 | 0.0 | 0 | 3 | NaN | NaN |
| dr-glute-bridges-1.crdownload | glute-bridge | drive | 277 | 0.0056 | 0.0021 | 0.0 | 0.0 | 0 | 7 | 0.074 | 0.072 |
| dr-glute-bridges-1 | glute-bridge | drive | 192 | 0.0107 | 0.0045 | 0.0 | 0.0 | 0 | 20 | 0.122 | 0.122 |
| dr-glute-bridges-10 | glute-bridge | drive | 603 | 0.0013 | 0.0004 | 0.0 | 0.0 | 0 | 3 | 0.043 | 0.043 |
| dr-glute-bridges-11 | glute-bridge | drive | 911 | 0.0030 | 0.0009 | 0.1 | 0.1 | 0 | 3 | 0.062 | 0.062 |
| dr-glute-bridges-2.crdownload | glute-bridge | drive | 208 | 0.0127 | 0.0068 | 0.0 | 0.0 | 0 | 3 | 0.085 | 0.089 |
| dr-glute-bridges-2 | glute-bridge | drive | 107 | 0.0029 | 0.0010 | 0.0 | 0.0 | 0 | 17 | 0.034 | 0.033 |
| dr-glute-bridges-3 | glute-bridge | drive | 325 | 0.0048 | 0.0015 | 0.0 | 0.0 | 0 | 17 | 0.031 | 0.030 |
| dr-glute-bridges-4 | glute-bridge | drive | 302 | 0.0050 | 0.0018 | 0.0 | 0.0 | 67 | 34 | 0.062 | 0.062 |
| dr-glute-bridges-5 | glute-bridge | drive | 179 | 0.0104 | 0.0041 | 0.0 | 0.0 | 67 | 30 | 0.044 | 0.044 |
| dr-glute-bridges-6 | glute-bridge | drive | 100 | 0.0051 | 0.0021 | 0.0 | 0.0 | 0 | 13 | 0.033 | 0.030 |
| dr-glute-bridges-7 | glute-bridge | drive | 559 | 0.0025 | 0.0007 | 0.0 | 0.0 | 0 | 7 | 0.108 | 0.110 |
| dr-glute-bridges-8 | glute-bridge | drive | 454 | 0.0087 | 0.0034 | 0.7 | 0.5 | 0 | 3 | 0.111 | 0.107 |
| dr-glute-bridges-9 | glute-bridge | drive | 189 | 0.0050 | 0.0022 | 0.5 | 0.0 | 0 | 7 | 0.072 | 0.072 |
| dr-lunges-1 | forward-lunge | drive | 439 | 0.0046 | 0.0025 | 0.0 | 0.0 | 0 | 20 | 0.050 | 0.049 |
| dr-lunges-10 | forward-lunge | drive | 123 | 0.4023 | 0.3543 | 7.0 | 4.4 | 0 | 3 | 0.699 | 0.704 |
| dr-lunges-11 | forward-lunge | drive | 227 | 0.0092 | 0.0061 | 0.0 | 0.0 | 0 | 7 | 0.342 | 0.339 |
| dr-lunges-12 | forward-lunge | drive | 310 | 0.0210 | 0.0162 | 1.3 | 1.3 | 0 | 7 | 0.101 | 0.100 |
| dr-lunges-13 | forward-lunge | drive | 449 | 0.0430 | 0.0399 | 2.7 | 3.1 | 0 | 3 | 0.081 | 0.081 |
| dr-lunges-2 | forward-lunge | drive | 294 | 0.0185 | 0.0142 | 1.7 | 1.7 | 0 | 7 | 0.124 | 0.124 |
| dr-lunges-3 | forward-lunge | drive | 120 | 0.1128 | 0.0937 | 2.8 | 1.8 | 0 | 3 | 0.522 | 0.518 |
| dr-lunges-4 | forward-lunge | drive | 108 | 0.0216 | 0.0192 | 0.0 | 0.0 | 0 | 3 | 0.214 | 0.213 |
| dr-lunges-5 | forward-lunge | drive | 187 | 0.0189 | 0.0167 | 0.0 | 0.0 | 0 | 3 | 0.112 | 0.111 |
| dr-lunges-6 | forward-lunge | drive | 150 | 0.0199 | 0.0124 | 13.6 | 13.6 | 0 | 3 | 0.100 | 0.100 |
| dr-lunges-7 | forward-lunge | drive | 182 | 0.0120 | 0.0102 | 0.0 | 0.0 | 0 | 10 | 0.070 | 0.070 |
| dr-lunges-8 | forward-lunge | drive | 298 | 0.0133 | 0.0091 | 0.3 | 0.3 | 0 | 10 | 0.080 | 0.081 |
| dr-lunges-9 | forward-lunge | drive | 345 | 0.0056 | 0.0026 | 0.0 | 0.0 | 67 | 30 | 0.216 | 0.216 |
| dr-neck-lateral-flexion-1 | neck-side-bend | drive | 503 | 0.0016 | 0.0005 | 0.0 | 0.0 | 0 | 10 | 0.127 | 0.128 |
| dr-neck-lateral-flexion-2 | neck-side-bend | drive | 232 | 0.0028 | 0.0009 | 0.0 | 0.0 | 0 | 3 | 0.455 | 0.449 |
| dr-neck-lateral-flexion-3 | neck-side-bend | drive | 230 | 0.0023 | 0.0007 | 0.0 | 0.0 | – | – | 0.029 | 0.028 |
| dr-neck-lateral-flexion-4 | neck-side-bend | drive | 896 | 0.0018 | 0.0005 | 0.0 | 0.0 | 0 | 3 | 0.195 | 0.190 |
| dr-neck-lateral-flexion-5 | neck-side-bend | drive | 447 | 0.0010 | 0.0003 | 0.0 | 0.0 | 0 | 3 | 0.054 | 0.053 |
| dr-neck-rotation-1 | neck-rotation | drive | 229 | 0.0033 | 0.0010 | 0.0 | 0.0 | – | – | 0.026 | 0.026 |
| dr-neck-rotation-10 | neck-rotation | drive | 165 | 0.0140 | 0.0099 | 0.0 | 0.0 | 0 | 3 | 0.067 | 0.068 |
| dr-neck-rotation-11 | neck-rotation | drive | 202 | 0.0026 | 0.0008 | 0.0 | 0.0 | 0 | 3 | 0.056 | 0.052 |
| dr-neck-rotation-2 | neck-rotation | drive | 585 | 0.0023 | 0.0007 | 0.0 | 0.0 | 0 | 7 | 0.071 | 0.072 |
| dr-neck-rotation-3 | neck-rotation | drive | 297 | 0.0067 | 0.0028 | 0.0 | 0.0 | 0 | 13 | 0.054 | 0.054 |
| dr-neck-rotation-4 | neck-rotation | drive | 143 | 0.0087 | 0.0045 | 0.0 | 0.0 | 0 | 3 | 0.072 | 0.072 |
| dr-neck-rotation-5 | neck-rotation | drive | 330 | 0.0045 | 0.0018 | 0.0 | 0.0 | – | – | 0.040 | 0.039 |
| dr-neck-rotation-6 | neck-rotation | drive | 325 | 0.0025 | 0.0010 | 0.0 | 0.0 | – | – | 0.046 | 0.048 |
| dr-neck-rotation-7 | neck-rotation | drive | 226 | 0.0057 | 0.0035 | 0.0 | 0.0 | – | – | NaN | NaN |
| dr-neck-rotation-8 | neck-rotation | drive | 239 | 0.0051 | 0.0018 | 0.0 | 0.0 | – | – | NaN | NaN |
| dr-neck-rotation-9 | neck-rotation | drive | 516 | 0.0031 | 0.0015 | 0.0 | 0.0 | 0 | 7 | 0.240 | 0.232 |
| dr-shoulder-abduction-1 | shoulder-abduction | drive | 248 | 0.0020 | 0.0007 | 0.0 | 0.0 | 0 | 7 | 0.051 | 0.052 |
| dr-shoulder-abduction-2 | shoulder-abduction | drive | 593 | 0.0019 | 0.0005 | 0.0 | 0.0 | 0 | 7 | 0.084 | 0.084 |
| dr-shoulder-abduction-3 | shoulder-abduction | drive | 819 | 0.0018 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.056 | 0.055 |
| dr-shoulder-abduction-4 | shoulder-abduction | drive | 90 | 0.0049 | 0.0015 | 10.3 | 10.3 | 0 | 3 | 0.165 | 0.162 |
| dr-shoulder-abduction-5 | shoulder-abduction | drive | 240 | 0.0025 | 0.0006 | 0.0 | 0.0 | 0 | 13 | 0.116 | 0.117 |
| dr-shoulder-abduction-6 | shoulder-abduction | drive | 208 | 0.0025 | 0.0007 | 0.0 | 0.0 | 0 | 13 | 0.020 | 0.020 |
| dr-shoulder-flexion-1 | shoulder-flexion | drive | 513 | 0.0033 | 0.0011 | 0.0 | 0.0 | 0 | 3 | 0.188 | 0.188 |
| dr-shoulder-flexion-2 | shoulder-flexion | drive | 833 | 0.0021 | 0.0006 | 0.0 | 0.0 | 0 | 3 | 0.196 | 0.197 |
| dr-shoulder-flexion-3 | shoulder-flexion | drive | 827 | 0.0022 | 0.0007 | 0.5 | 0.5 | 0 | 3 | 0.057 | 0.056 |
| dr-shoulder-flexion-4 | shoulder-flexion | drive | 669 | 0.0047 | 0.0016 | 0.3 | 0.3 | 0 | 3 | 0.060 | 0.058 |
| dr-shoulder-flexion-5 | shoulder-flexion | drive | 242 | 0.0027 | 0.0010 | 0.0 | 0.0 | 0 | 7 | 0.079 | 0.078 |
| dr-squat-1 | squat | drive | 156 | 0.0107 | 0.0062 | 0.0 | 0.0 | 0 | 13 | 0.078 | 0.079 |
| dr-squat-10 | squat | drive | 214 | 0.0431 | 0.0389 | 0.0 | 0.0 | 0 | 3 | 0.233 | 0.232 |
| dr-squat-11 | squat | drive | 313 | 0.0135 | 0.0098 | 0.0 | 0.0 | 0 | 10 | 0.121 | 0.123 |
| dr-squat-12 | squat | drive | 440 | 0.0066 | 0.0028 | 0.0 | 0.0 | 0 | 17 | 0.080 | 0.084 |
| dr-squat-13 | squat | drive | 420 | 0.0079 | 0.0041 | 0.0 | 0.0 | 0 | 10 | 0.361 | 0.359 |
| dr-squat-2 | squat | drive | 408 | 0.0052 | 0.0021 | 0.2 | 0.2 | 0 | 17 | 0.149 | 0.149 |
| dr-squat-3 | squat | drive | 178 | 0.0239 | 0.0153 | 1.1 | 1.7 | 0 | 10 | 0.129 | 0.133 |
| dr-squat-4 | squat | drive | 246 | 0.0071 | 0.0045 | 0.0 | 0.0 | 0 | 13 | 0.092 | 0.093 |
| dr-squat-5 | squat | drive | 362 | 0.0100 | 0.0062 | 0.0 | 0.0 | 0 | 20 | 0.152 | 0.151 |
| dr-squat-6 | squat | drive | 185 | 0.0647 | 0.0589 | 0.6 | 0.6 | 0 | 3 | 0.246 | 0.241 |
| dr-squat-7 | squat | drive | 127 | 0.0760 | 0.0737 | 0.0 | 0.0 | 0 | 3 | 0.108 | 0.111 |
| dr-squat-8 | squat | drive | 203 | 0.0267 | 0.0203 | 0.0 | 0.0 | 0 | 3 | 0.049 | 0.059 |
| dr-squat-9 | squat | drive | 187 | 0.0173 | 0.0134 | 0.5 | 0.5 | 0 | 7 | 0.170 | 0.171 |
