# P4.8 adaptive resource management: relative budgets, 10 Dec 2026

Defect: the fixed budgets (primary cost p95 <= 45 ms, frame gap p95 <= 100 ms) switch secondary verification off
entirely on any device whose primary alone is slower, e.g. this sandbox (55-80 ms on CPU), whether or not the
secondary would actually hurt it.

Change (switch `secondaryRelativeBudgets`, off): protect the primary relative to ITS OWN baseline on this device,
measured over the first 3 s before any dispatch: dispatch only while primary cost p95 and frame-gap p95 stay within
+25% of baseline, never above hard ceilings (120 / 160 ms: slower devices get no verification), and the secondary's
share of wall time over 10 s stays <= 10%. Breaking a limit suspends with back-off, exactly as before.

Results (`live-budgets.md`, INTEGRATION on the sandbox CPU, not a phone):
- Fixed budgets: 0 secondary inferences on either video (suspended: "primary cost p95 58-67 ms").
- Relative budgets: 1-22 real MoveNet inferences per 30 s; the orchestrator itself backed off whenever the primary's
  p95 rose > 25% above its baseline (the secondary competes for the same 2 cores), so the primary was not degraded:
  fps 16.3-18.6 vs 16.9-17.2 primary-only, capture-to-render p95 88-97 vs 90-94 ms (noise about +-5 ms).
- Trade-off: on pose_1 the protection allowed only 1 inference without the audit trigger: on a 2-core machine,
  protecting the primary and verifying often are in direct conflict. Not relaxed.
- Worker kill (fault injection): hung worker detected by the hard limit, terminated, reloaded; verification resumed;
  after a second kill the model was disabled for the session (strike rule); overlapping requests refused; primary
  unaffected.
- Not investigated with measurements: GPU contention (no GPU here), frame-copy overhead in isolation, phone thermals.
