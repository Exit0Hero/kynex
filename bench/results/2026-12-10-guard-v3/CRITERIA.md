# P4.1 acceptance criteria (frozen 10 Dec 2026, before implementation)

Candidate D = time-aware joint-jump guard. Compared on identical inputs with B (Phase 2 guard) and C (Phase 3 adaptive v2).
At most two attempts (anti-loop rule); a failed candidate stays disabled.

R1 Real development video (bench/realvideo/guard.ts; 8 unmodified real landmark streams x 10 timing schedules):
   all-schedule flag rate <= B's 8.30%, and no single schedule more than 1 percentage point above B.
R2 Synthetic injected confident errors (bench/multimodel/sim.ts, unchanged generator, 96 sequences), D with tracker
   bridging: error frames accepted <= 5% (must be < B's 12.5%); recall >= C's 93.5%; false reps <= 1; interruptions
   <= 155 (B); metric availability >= 96.0%.
R3 Synthetic without errors: identical rep metrics to no guard, 0 flagged frames.
R4 Timing suite (P4.2, bench/timing): smooth synthetic movement at 5-60 fps and with drops / duplicates / out-of-order /
   freezes / speed changes: false-flag rate <= B per condition; injected-error detection reported separately.
Fixtures, seeds and error models are not changed to obtain these numbers.
