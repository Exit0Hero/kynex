| model | split | clips | labelled exact | labelled |error| | over-counts (clips) | negative false reps | never placed | person % med | required-joint % med | detect ms med / p95 |
|---|---|---|---|---|---|---|---|---|---|---|
| full-gpu | dev | 19 | 7/10 | 5 | 1 | 0 | 3 | 100 | 91 | 12 / 27.8 |
| lite-gpu | dev | 19 | 8/10 | 4 | 1 | 0 | 4 | 100 | 87 | 10.7 / 20.6 |
| heavy-gpu | dev | 19 | 7/10 | 5 | 0 | 0 | 3 | 100 | 69 | 18.5 / 29.7 |
| full-gpu | heldout | 8 | 3/8 | 19 | 0 | 0 | 3 | 100 | 100 | 41.1 / 82.3 |
| lite-gpu | heldout | 8 | 3/8 | 19 | 0 | 0 | 3 | 100 | 100 | 45.1 / 74.6 |
| heavy-gpu | heldout | 8 | 2/8 | 21 | 0 | 0 | 3 | 100 | 84 | 40.7 / 91.7 |
| full-gpu | neg | 13 | 13/13 | 0 | 0 | 0 | 5 | 63 | 15 | 30.3 / 77.2 |
| lite-gpu | neg | 13 | 12/13 | 1 | 1 | 1 | 6 | 59 | 5 | 30.9 / 70.5 |
| heavy-gpu | neg | 13 | 13/13 | 0 | 0 | 0 | 6 | 73 | 0 | 35.5 / 90.8 |
| full-gpu | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 87 | 12.4 / 28.7 |
| lite-gpu | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 87 | 10.1 / 19.7 |
| heavy-gpu | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 87 | 18.6 / 28.2 |
| full-gpu | val | 15 | 5/5 | 0 | 0 | 0 | 3 | 100 | 84 | 13.1 / 31.2 |
| lite-gpu | val | 15 | 4/5 | 3 | 0 | 0 | 2 | 100 | 77 | 10.3 / 23.1 |
| heavy-gpu | val | 15 | 5/5 | 0 | 0 | 0 | 3 | 100 | 73 | 17.7 / 27.9 |
| full-gpu | ALL | 64 | 28/36 | 24 | 1 | 0 | 16 | 100 | 84 | 13.5 / 33 |
| lite-gpu | ALL | 64 | 27/36 | 27 | 2 | 1 | 17 | 100 | 77 | 11.7 / 26.5 |
| heavy-gpu | ALL | 64 | 27/36 | 26 | 0 | 0 | 17 | 100 | 49 | 19.6 / 33.4 |

| model | clips (stability) | raw jitter median (torso) | raw limb-length CV median | raw spike frames median % | drawn jitter median |
|---|---|---|---|---|---|
| full-gpu | 89 | 0.0116 | 0.115 | 0.00 | 0.0061 |
| lite-gpu | 89 | 0.0140 | 0.135 | 0.15 | 0.0072 |
| heavy-gpu | 89 | 0.0079 | 0.092 | 0.00 | 0.0041 |

Per labelled clip (counted / label):
  dr-calf-raises-12 (label 0): full-gpu 0, lite-gpu 1, heavy-gpu 0
  dr-lunges-12 (label 4): full-gpu 4, lite-gpu 5, heavy-gpu 4
  dr-lunges-5 (label 5): full-gpu 5, lite-gpu 5, heavy-gpu 3
  dr-lunges-7 (label 4): full-gpu 5, lite-gpu 4, heavy-gpu 4
  dr-shoulder-flexion-5 (label 3): full-gpu 3, lite-gpu 0, heavy-gpu 3
  dr-squat-7 (label 6): full-gpu 5, lite-gpu 6, heavy-gpu 5
  dr-squat-8 (label 6): full-gpu 6, lite-gpu 6, heavy-gpu 5
