# Phone check, one-person against two-person mode (PHYSICAL, 25 Dec 2026, owner's phone)

**Setup:**
- **Phone:** Adreno 740 GPU.
- **Page:** `phone-session.html?order=full1,full2,full1,full2&script=jitter&sustain=0`.
- **Each part:** 20 s standing still, then 10 slow squats, with the owner on the same mark.
- **What is measured:** the raw model points of the leg joints, in torso lengths (no drawing filter).
- **Squats** are counted by the page's simple knee-angle rule, not the app's tracker.
- **Local file:** `data/phone-session/session-phone-1798223127832.json` (summary numbers only).

| Part | Mode | Still jitter | Moving shake | Squats (of 10) | Frame time med / p95 | Results/s | Capture-to-result |
|---|---|---|---|---|---|---|---|
| 1 | one-person, GPU | 0.0023 | 0.0079 | 9 | 32.9 / 36.3 ms | 19.1 | 40 ms |
| 2 | two-person, GPU | 0.0152 | 0.0301 | 8 | 55.8 / 61.1 ms | 16.7 | 82 ms |
| 3 | one-person, GPU | 0.0020 | 0.0083 | 10 | 32.6 / 35.5 ms | 19.4 | 39 ms |
| 4 | two-person, **CPU** | 0.0186 | 0.0374 | 9 | 95.3 / 102.5 ms | 10.5 | 119 ms |

- **Part 4 is not like for like:** the phone's GPU set-up did not finish within 20 s, so it ran on the processor.
- **Like-for-like comparison** (GPU parts 1 and 3 against part 2):

| O4 measure | Required | Result |
|---|---|---|
| Still jitter | ≤ 0.60× | **0.14×** (−86 %), pass |
| Moving shake | ≤ 0.70× | **0.27×** (−73 %), pass |
| Squats counted | ≥ two-person | 9 and 10 against 8, pass |
| Frame time | not worse | 32.8 against 55.8 ms (−41 %), pass |

**Verdict:** O4 passes. The phone gain is larger than on recordings: about 7× steadier still, against about 2×.
