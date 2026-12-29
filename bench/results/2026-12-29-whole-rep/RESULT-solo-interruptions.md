# Whole-rep check: solo tracking interruptions inserted into real recordings (29 Dec 2026)

Evidence: RECORDED (65 real single-person clips, real MediaPipe landmarks) with **inserted** losses: every second counted
rep of the baseline run (36 reps) has its frames blanked from a point in the rep (10 %, 50 % or 90 % of its duration) for
100, 300, 600 or 1500 ms. The 51 other counted reps are the clean neighbours. Check on = the tracker option as the app
feeds it (`WR=2`); check off = today's patient camera. Tool: `eval-videos.ts INJECT=...`. This is not the phone
palm-over-lens test (still pending, owner, solo).

| Loss at | Length | Check ON: interrupted reps kept / clean kept / invented | Check OFF (today) |
|---|---|---|---|
| start (10 %) | 0.1 s | **0/36** · 51/51 · 0 | 34/36 · 51/51 · 0 |
| | 0.3 s | **0/36** · 51/51 · 0 | 32/36 · 51/51 · 0 |
| | 0.6 s | **0/36** · 51/51 · 0 | 31/36 · 51/51 · 0 |
| | 1.5 s | 0/36 · 37/51 · 0 | 0/36 · 37/51 · 0 |
| middle (50 %) | 0.1 s | **0/36** · 51/51 · 0 | 36/36 · 51/51 · 0 |
| | 0.3 s | **0/36** · 51/51 · 0 | 36/36 · 51/51 · 0 |
| | 0.6 s | **0/36** · 45/51 · 0 | 28/36 · 45/51 · 0 |
| | 1.5 s | 0/36 · 33/51 · 0 | 0/36 · 33/51 · 0 |
| end (90 %) | 0.1 s | 4/36 · 51/51 · 0 | 35/36 · 51/51 · 0 |
| | 0.3 s | **0/36** · 51/51 · 0 | 34/36 · 51/51 · 0 |
| | 0.6 s | 6/36 · **45/51** · 0 | 31/36 · 51/51 · 0 |
| | 1.5 s | 0/36 · 30/51 · 0 | 0/36 · 30/51 · 0 |

- **Interrupted reps:** today's camera keeps most reps with a loss under 1 s (it bridges short losses); with the check on
  they are discarded (136 of 144), and **no rep is ever invented** in either mode.
- **The 10 "kept" with the check on** (end, 0.1 and 0.6 s) all closed *before* the inserted loss began: the camera saw the
  whole rep, so keeping it is correct.
- **The 6 clean reps lost only with the check on** (end, 0.6 s) each started within 1 s after a loss with no rest frame in
  between, so the loss fell in their approach (attempt-2 span from the last rest). That is by design and is the cost.
- **1.5 s losses and the clean reps lost at 0.5 / 0.6 s** behave identically with the check on and off (today's gap rules).
- **Recovery:** after every inserted loss the following clean reps count again unless the loss reached into them.
  Phone session 1 part 5 (step out 5 s, back) recovered and counted 3 + 3 (PHYSICAL).
