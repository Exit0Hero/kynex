# Day 5 loss recovery, attempt 1: FAILS D5-1 (30 Dec 2026)

Injected losses with the candidate on (`injected-attempt1.md`): identical to the baseline in every cell. Clean reps
lost only with the check on: **6 (limit 3)**. Invented 0. Remaining rules not run (a failed rule ends the attempt).

**Why (traced with `DOUBT_TRACE`):** the loss itself was not the doubt that voided the 6 reps. After every loss the
person guard withholds 2 frames while it re-confirms the same person ("recovering"), then re-confirms it
("recovered"), and for the next 2 frames reports "verify" only because the person has been back for fewer than 3
frames. The whole-rep feed treats both as identity doubts, so they void the rep from its onset. In all 6 cases the
rep's first measured frame is at, or up to 130 ms after, the re-confirmation (squat-7 4800/4800, 7467/7467; squat-8
4733/4867; lunges-13 8267/8400; lunges-5 5667/5667, 9933 vs 9867). No re-acquisition, readiness, size or distractor
doubt was raised in any of them.

The switch stays off. Attempt 2 below.
