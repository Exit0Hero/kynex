# Day 4 occlusion study (SIMULATED): bands from seeds 101-140, judged on 501-540

## S3-7 bands (exercise x front view x fully seen)

| Exercise | Band (deg) | dev trials | dev p95 | val trials | val p95 | val covered | Pass |
|---|---|---|---|---|---|---|---|
| squat | 6.5 | 3516 | 6.12 | 3509 | 6.07 | 96.1 % | pass |
| shoulder-abduction | 6.5 | 3522 | 6.01 | 3521 | 5.92 | 96.6 % | pass |
| marching | 15.0 | 3505 | 14.61 | 3495 | 14.96 | 95.1 % | pass |

**S3-7: PASS**

## S3-6 occlusion and combined sets (seeds 501-540)

| Exercise | Episodes | fully seen | partly seen | hidden | hidden included | included | included beyond band | % | Pass |
|---|---|---|---|---|---|---|---|---|---|
| squat | 1274 | 954 | 30 | 290 | 0 | 954 | 77 | 8.1 | FAIL |
| shoulder-abduction | 1279 | 962 | 18 | 299 | 0 | 962 | 49 | 5.1 | FAIL |
| marching | 1271 | 948 | 9 | 314 | 0 | 948 | 58 | 6.1 | FAIL |

**S3-6: FAIL**

## Error by class (all sets, seeds 501-540): median / p95 deg (n)

- squat fully-seen: 1.56 / 6.07 (3509)
- squat partly-seen: 1.37 / 4.72 (30)
- squat hidden: 1.99 / 6.18 (290)
- shoulder-abduction fully-seen: 1.52 / 5.92 (3521)
- shoulder-abduction partly-seen: 12.50 / 16.50 (18)
- shoulder-abduction hidden: 10.42 / 17.30 (299)
- marching fully-seen: 9.59 / 14.96 (3495)
- marching partly-seen: 8.22 / 13.86 (9)
- marching hidden: 8.38 / 15.43 (314)

## Included episodes by set (seeds 501-540): kept of matched, p95 deg

- squat clean: 640 of 640 kept, p95 0.47
- squat noise: 639 of 639 kept, p95 5.19
- squat spikes: 637 of 637 kept, p95 6.28
- squat irregular: 639 of 639 kept, p95 5.78
- squat occlusion: 479 of 639 kept, p95 6.08
- squat combined: 475 of 635 kept, p95 8.52
- shoulder-abduction clean: 640 of 640 kept, p95 0.01
- shoulder-abduction noise: 640 of 640 kept, p95 5.35
- shoulder-abduction spikes: 640 of 640 kept, p95 5.60
- shoulder-abduction irregular: 639 of 639 kept, p95 6.79
- shoulder-abduction occlusion: 480 of 640 kept, p95 5.15
- shoulder-abduction combined: 482 of 639 kept, p95 7.78
- marching clean: 640 of 640 kept, p95 11.14
- marching noise: 636 of 636 kept, p95 15.49
- marching spikes: 637 of 637 kept, p95 15.13
- marching irregular: 634 of 634 kept, p95 15.33
- marching occlusion: 470 of 633 kept, p95 14.66
- marching combined: 478 of 638 kept, p95 17.17
