| model | split | clips | labelled exact | labelled |error| | over-counts (clips) | negative false reps | never placed | person % med | required-joint % med | detect ms med / p95 |
|---|---|---|---|---|---|---|---|---|---|---|
| full | fresh | 44 | 14/19 | 19 | 0 | 0 | 18 | 100 | 15 | 39.3 / 84.2 |
| lite | fresh | 44 | 13/19 | 20 | 1 | 1 | 19 | 100 | 18 | 31.7 / 76.4 |
| heavy | fresh | 44 | 14/19 | 19 | 0 | 0 | 18 | 100 | 0 | 43.6 / 108.8 |
| cal | fresh | 44 | 14/19 | 19 | 0 | 0 | 18 | 100 | 26 | 43.6 / 108.8 |
| mix | fresh | 44 | 14/19 | 19 | 0 | 0 | 17 | 100 | 26 | 39.3 / 84.2 |
| full | seen | 46 | 14/17 | 5 | 1 | 0 | 8 | 100 | 90 | 14.3 / 33.2 |
| lite | seen | 46 | 14/17 | 7 | 1 | 0 | 8 | 100 | 87 | 11.4 / 28 |
| heavy | seen | 46 | 13/17 | 7 | 0 | 0 | 8 | 100 | 73 | 18.7 / 40.9 |
| cal | seen | 46 | 14/17 | 6 | 0 | 0 | 8 | 100 | 92 | 18.7 / 40.9 |
| mix | seen | 46 | 14/17 | 5 | 1 | 0 | 8 | 100 | 91 | 14.3 / 33.2 |
| full | ALL | 90 | 28/36 | 24 | 1 | 0 | 26 | 100 | 61 | 20 / 47.2 |
| lite | ALL | 90 | 27/36 | 27 | 2 | 1 | 27 | 100 | 53 | 16.4 / 44.4 |
| heavy | ALL | 90 | 27/36 | 26 | 0 | 0 | 26 | 100 | 14 | 29.4 / 61.5 |
| cal | ALL | 90 | 28/36 | 25 | 0 | 0 | 26 | 100 | 66 | 29.4 / 61.5 |
| mix | ALL | 90 | 28/36 | 24 | 1 | 0 | 25 | 100 | 72 | 20 / 47.2 |

| model | clips (stability) | raw jitter median (torso) | raw limb-length CV median | raw spike frames median % | drawn jitter median |
|---|---|---|---|---|---|
| full | 89 | 0.0116 | 0.115 | 0.00 | 0.0061 |
| lite | 89 | 0.0140 | 0.135 | 0.12 | 0.0072 |
| heavy | 89 | 0.0079 | 0.092 | 0.00 | 0.0041 |
| cal | 89 | 0.0091 | 0.104 | 0.00 | 0.0042 |
| mix | 89 | 0.0111 | 0.114 | 0.00 | 0.0054 |

Per labelled clip (counted / label):
  dr-calf-raises-12 (label 0): full 0, lite 1, heavy 0, cal 0, mix 0
  dr-lunges-12 (label 4): full 4, lite 5, heavy 4, cal 4, mix 4
  dr-lunges-5 (label 5): full 5, lite 5, heavy 3, cal 3, mix 5
  dr-lunges-7 (label 4): full 5, lite 4, heavy 4, cal 4, mix 5
  dr-shoulder-flexion-5 (label 3): full 3, lite 0, heavy 3, cal 3, mix 3
  dr-squat-7 (label 6): full 5, lite 6, heavy 5, cal 5, mix 5
  dr-squat-8 (label 6): full 6, lite 6, heavy 5, cal 6, mix 6
