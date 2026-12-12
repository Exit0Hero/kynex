# Confident-error detection: frame-level rates

| Data | Signals | Error frames flagged (TPR) | Error onsets flagged | Clean frames flagged (FPR) | False-flag frames / min |
|---|---|---|---|---|---|
| SYNTHETIC injected errors | guard | 95.9% (2342/2443) | 99.0% | 0.59% | 7.6 |
| SYNTHETIC injected errors | detector | 48.1% (1174/2443) | 56.3% | 1.07% | 13.9 |
| SYNTHETIC injected errors | both | 95.9% (2342/2443) | 99.0% | 1.51% | 19.7 |
| SYNTHETIC no errors | guard | – | – | 0.00% | 0.0 |
| SYNTHETIC no errors | detector | – | – | 0.00% | 0.0 |
| SYNTHETIC no errors | both | – | – | 0.00% | 0.0 |
| REAL dev video pose1 (30 fps, clean) | guard | – | – | 1.67% (2/120) | 30.3 |
| REAL dev video pose1 (30 fps, clean) | detector | – | – | 22.50% (27/120) | 408.4 |
| REAL dev video pose1 (30 fps, clean) | both | – | – | 22.50% (27/120) | 408.4 |
| REAL dev video squats (5 fps, clean) | guard | – | – | 0.00% (0/65) | 0.0 |
| REAL dev video squats (5 fps, clean) | detector | – | – | 0.00% (0/65) | 0.0 |
| REAL dev video squats (5 fps, clean) | both | – | – | 0.00% (0/65) | 0.0 |
