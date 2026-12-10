# P5.1 secondary-assisted joint recovery: acceptance criteria (frozen before implementation, 10 Dec 2026)

Candidate E = time-aware guard with `secondaryAssisted` (strict continuity rule; holds released by a fresh independent
confirmation from the live SecondaryVerifier), compared on identical inputs with B (Phase 2 guard) and D (Phase 4
time-aware guard). At most two attempts; a failing candidate stays disabled.

E1 Real development video (8 real streams x 10 timing schedules as bench/realvideo/guard.ts; secondary = the REAL MoveNet
   Lightning (crop) output for the same frame, delivered by a fake worker after 100 ms through the real verifier):
   frames flagged <= B's 8.30%.
E2 Synthetic injected errors (bench/multimodel/sim.ts generator and seeds, simulated secondary as in Phase 2):
   error frames accepted <= 5%; recall >= 93.5%; false reps <= 1; interruptions <= 155; availability >= 96.0%.
E3 Synthetic without errors: identical to no guard.
