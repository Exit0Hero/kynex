| model | split | clips | labelled exact | labelled |error| | over-counts (clips) | negative false reps | never placed | person % med | required-joint % med | detect ms med / p95 |
|---|---|---|---|---|---|---|---|---|---|---|
| full | dev | 19 | 7/10 | 5 | 1 | 0 | 3 | 100 | 91 | 12 / 27.8 |
| mix | dev | 19 | 7/10 | 5 | 1 | 0 | 2 | 100 | 92 | 12 / 27.8 |
| full | heldout | 8 | 3/8 | 19 | 0 | 0 | 3 | 100 | 100 | 41.1 / 82.3 |
| mix | heldout | 8 | 3/8 | 19 | 0 | 0 | 3 | 100 | 100 | 41.1 / 82.3 |
| full | neg | 13 | 13/13 | 0 | 0 | 0 | 5 | 63 | 15 | 30.3 / 77.2 |
| mix | neg | 13 | 13/13 | 0 | 0 | 0 | 5 | 80 | 19 | 30.3 / 77.2 |
| full | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 87 | 12.4 / 28.7 |
| mix | test | 9 | 0/0 | 0 | 0 | 0 | 2 | 99 | 87 | 12.4 / 28.7 |
| full | val | 15 | 5/5 | 0 | 0 | 0 | 3 | 100 | 84 | 13.1 / 31.2 |
| mix | val | 15 | 5/5 | 0 | 0 | 0 | 4 | 100 | 91 | 13.1 / 31.2 |
| full | ALL | 64 | 28/36 | 24 | 1 | 0 | 16 | 100 | 84 | 13.5 / 33 |
| mix | ALL | 64 | 28/36 | 24 | 1 | 0 | 16 | 100 | 82 | 13.5 / 33 |

| model | clips (stability) | raw jitter median (torso) | raw limb-length CV median | raw spike frames median % | drawn jitter median |
|---|---|---|---|---|---|
| full | 90 | 0.0119 | 0.115 | 0.00 | 0.0062 |
| mix | 90 | 0.0111 | 0.115 | 0.22 | 0.0056 |

Per labelled clip (counted / label):
