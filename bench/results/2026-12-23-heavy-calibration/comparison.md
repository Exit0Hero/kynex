| model | split | clips | labelled exact | labelled |error| | over-counts (clips) | negative false reps | never placed | person % med | required-joint % med | detect ms med / p95 |
|---|---|---|---|---|---|---|---|---|---|---|
| full | dev | 19 | 7/10 | 5 | 1 | 0 | 3 | 100 | 91 | 12 / 27.8 |
| heavy | dev | 19 | 7/10 | 5 | 0 | 0 | 3 | 100 | 69 | 18.5 / 29.7 |
| heavy-cal | dev | 19 | 8/10 | 4 | 0 | 0 | 3 | 100 | 91 | 18.5 / 29.7 |
| full | heldout | 8 | 3/8 | 19 | 0 | 0 | 3 | 100 | 100 | 41.1 / 82.3 |
| heavy | heldout | 8 | 2/8 | 21 | 0 | 0 | 3 | 100 | 84 | 40.7 / 91.7 |
| heavy-cal | heldout | 8 | 2/8 | 21 | 0 | 0 | 3 | 100 | 100 | 40.7 / 91.7 |
| full | neg | 13 | 13/13 | 0 | 0 | 0 | 5 | 63 | 15 | 30.3 / 77.2 |
| heavy | neg | 13 | 13/13 | 0 | 0 | 0 | 6 | 73 | 0 | 35.5 / 90.8 |
| heavy-cal | neg | 13 | 13/13 | 0 | 0 | 0 | 6 | 73 | 9 | 35.5 / 90.8 |
| full | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 87 | 12.4 / 28.7 |
| heavy | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 87 | 18.6 / 28.2 |
| heavy-cal | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 87 | 18.6 / 28.2 |
| full | val | 15 | 5/5 | 0 | 0 | 0 | 3 | 100 | 84 | 13.1 / 31.2 |
| heavy | val | 15 | 5/5 | 0 | 0 | 0 | 3 | 100 | 73 | 17.7 / 27.9 |
| heavy-cal | val | 15 | 5/5 | 0 | 0 | 0 | 3 | 100 | 94 | 17.7 / 27.9 |
| full | ALL | 64 | 28/36 | 24 | 1 | 0 | 16 | 100 | 84 | 13.5 / 33 |
| heavy | ALL | 64 | 27/36 | 26 | 0 | 0 | 17 | 100 | 49 | 19.6 / 33.4 |
| heavy-cal | ALL | 64 | 28/36 | 25 | 0 | 0 | 17 | 100 | 87 | 19.6 / 33.4 |

| model | clips (stability) | raw jitter median (torso) | raw limb-length CV median | raw spike frames median % | drawn jitter median |
|---|---|---|---|---|---|
| full | 89 | 0.0116 | 0.115 | 0.00 | 0.0061 |
| heavy | 89 | 0.0079 | 0.092 | 0.00 | 0.0041 |
| heavy-cal | 89 | 0.0091 | 0.104 | 0.00 | 0.0042 |

Per labelled clip (counted / label):
  dr-lunges-5 (label 5): full 5, heavy 3, heavy-cal 3
  dr-lunges-7 (label 4): full 5, heavy 4, heavy-cal 4
  dr-squat-8 (label 6): full 6, heavy 5, heavy-cal 6
