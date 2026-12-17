# Phase 3 camera recovery checks

Run `node bench/phase3/stress.mjs` and `node --test bench/phase3/robustness.test.mjs` from the root with Node 24. For comparison supply the path to subject-continuity.ts from 2a61d8a as the stress script argument.

Each matrix combines five frame intervals, three scales and both candidate orders. Before and after counts across 30 cases per scenario were as follows.

| Scenario | Phase 2 | Phase 3 |
|---|---:|---:|
| Premature delivery after repeated long gaps | 30 | 0 |
| Stale multi-person resume | 30 | 0 |
| Mixed timestamps accepted | 30 | 0 |
| Gross body-size mismatch accepted | 30 | 0 |
| Valid recoveries | 30 | 30 |
| Unambiguous warm-up frames lost | 0 | 0 |
| Overlaps accepted | 0 | 0 |

Synthetic 15-minute sequence at 30 fps selected the intended pose on all 26,910 visible frames with 90 isolated misses. No device timing, raw camera inference or real identity validation is implied. The continuity selector uses spatial and size evidence. Similar-size replacements remain possible. More conservative recovery may delay return after rapid perspective changes. Verify on physical phones with side views, lighting changes, interruptions and bystanders before release. The environmental test uses grayscale arrays and verifies the text update while speech is cooling down.
