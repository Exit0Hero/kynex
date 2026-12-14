# Left/right limb swap guard: evaluation, 9 Dec 2026

**Evidence: SYNTHETIC.** The weakness is injected, not measured on real recordings: how often MediaPipe exchanges
left/right labels on our users' videos is unknown (CAMERA_ROADMAP saw none on front-view arm raises). This shows what
an exchange does to the engine and what the guard recovers; it does not show the problem is frequent.

Injected: label exchange episodes of 2-8 frames, 0.5 per second, arms or legs, with landmark noise
(`EXTRA_PERTURBATIONS.swaps`). Squat and shoulder abduction (alternating), slow/normal/fast, 15 and 30 fps, seeds 101-108,
96 sequences.

| Engine | Precision | Recall | False reps | Full correct | Left/right errors | Peak abs err med / p95 | Tracker interruptions |
|---|---|---|---|---|---|---|---|
| Original engine (A) | 97.9% | 93.2% | 13 | 91.3% | 1.9% | 2.9 / 13.0 | 0 |
| Experimental, guard off (B) | 97.9% | 93.2% | 13 | 91.3% | 1.9% | 2.9 / 13.0 | 0 |
| Guard attempt 1 (300 ms reference, all exercises) | 99.0% | 92.8% | 6 | 89.4% | 1.9% | 2.8 / 12.6 | – |
| **Guard attempt 2** (1 s during an exchange, one-sided/alternating only) | **99.7%** | 93.2% | **2** | 91.5% | **0.6%** | 2.7 / 11.1 | **62** |

Attempt 1 failed its purpose: at 15 fps long exchanges outlived the 300 ms reference and were accepted as the truth (no
change in left/right errors), and hiding legs on squats (which average both knees, so an exchange changes nothing)
lost frames (squat missed reps 15 -> 19). Attempt 2 fixed both. Per the two-attempt rule there is no attempt 3.

Without exchanges (shoulder abduction, all six default perturbations, 15/30 fps, 288 sequences), guard on and off give
identical results to the last digit: no false flags under noise, depth spikes, irregular frames or occlusion.

Cost: 62 tracker "can't see" interruptions over 96 sequences while arms are marked not observed. On a real phone that
would be visible as pauses if exchanges are frequent. Keep the switch off until recordings show how often exchanges
happen.
