| model | split | clips | labelled exact | labelled |error| | over-counts (clips) | negative false reps | never placed | person % med | required-joint % med | detect ms med / p95 |
|---|---|---|---|---|---|---|---|---|---|---|
| native | dev | 19 | 7/10 | 5 | 1 | 0 | 3 | 100 | 91 | 12 / 27.8 |
| h480 | dev | 19 | 7/10 | 5 | 1 | 0 | 3 | 100 | 91 | 13.4 / 17.7 |
| h360 | dev | 19 | 7/10 | 5 | 1 | 0 | 3 | 100 | 91 | 13.4 / 17.4 |
| native | heldout | 8 | 3/8 | 19 | 0 | 0 | 3 | 100 | 100 | 41.1 / 82.3 |
| h480 | heldout | 8 | 2/8 | 21 | 0 | 0 | 3 | 100 | 100 | 12.2 / 20.7 |
| h360 | heldout | 8 | 2/8 | 21 | 0 | 0 | 3 | 100 | 100 | 13.7 / 23.6 |
| native | neg | 13 | 13/13 | 0 | 0 | 0 | 5 | 63 | 15 | 30.3 / 77.2 |
| h480 | neg | 13 | 13/13 | 0 | 0 | 0 | 6 | 47 | 7 | 12.6 / 20.8 |
| h360 | neg | 13 | 13/13 | 0 | 0 | 0 | 7 | 46 | 6 | 12.6 / 19.7 |
| native | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 87 | 12.4 / 28.7 |
| h480 | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 85 | 13 / 18 |
| h360 | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 85 | 13.6 / 17.6 |
| native | val | 15 | 5/5 | 0 | 0 | 0 | 3 | 100 | 84 | 13.1 / 31.2 |
| h480 | val | 15 | 5/5 | 0 | 0 | 0 | 2 | 100 | 79 | 12.2 / 17.7 |
| h360 | val | 15 | 5/5 | 0 | 0 | 0 | 3 | 100 | 88 | 13.1 / 17 |
| native | ALL | 64 | 28/36 | 24 | 1 | 0 | 16 | 100 | 84 | 13.5 / 33 |
| h480 | ALL | 64 | 27/36 | 26 | 1 | 0 | 16 | 100 | 79 | 12.8 / 18.1 |
| h360 | ALL | 64 | 27/36 | 26 | 1 | 0 | 18 | 100 | 85 | 13.2 / 17.7 |

| model | clips (stability) | raw jitter median (torso) | raw limb-length CV median | raw spike frames median % | drawn jitter median |
|---|---|---|---|---|---|
| native | 89 | 0.0116 | 0.115 | 0.00 | 0.0061 |
| h480 | 89 | 0.0106 | 0.111 | 0.00 | 0.0059 |
| h360 | 89 | 0.0099 | 0.123 | 0.00 | 0.0058 |

Per labelled clip (counted / label):
  dr-lunges-5 (label 5): native 5, h480 3, h360 4
  dr-squat-3 (label 6): native 5, h480 5, h360 4
