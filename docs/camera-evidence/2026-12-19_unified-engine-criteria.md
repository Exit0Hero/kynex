# One camera engine for every patient (frozen before implementation)

Owner decision, 19 Dec 2026 (in chat): "Experimental for all". The Original/Experimental choice is removed; every entry
point runs the experimental engine (`lib/motion-experimental`); `lib/motion` stays unchanged in the repository as a
frozen offline baseline (replay and benchmark comparisons only). Real patients receive this only when the owner merges,
after physical testing. MoveNet/hand/face files stay opt-in (owner decision, same message).

This changes existing behaviour on purpose; tests that encoded "real patients get the original engine" are rewritten to
the new rule and listed in the report.

## Criteria

- U1 Engine gate (`engine.ts`): every account (test or not, account still unknown excepted) gets the experimental engine.
  No saved choice is read. Camera-switch overrides (`kynex-camera-switches`) apply to test accounts only; real patients
  always get the reviewed defaults (`EXPERIMENTAL_SWITCHES`).
- U2 Entry points: prescribed sessions, Try it (Care > Learn, staff library) and the session player's prewarm all use
  the U1 gate. No entry point constructs the original tracker. Movement Lab stays test-account only.
- U3 Research stays research: the research overlay, face-shadow diagnostics, Movement Lab, camera-switch overrides, the
  worker-inference test switch and the stepping test switch remain test-account only.
- U4 Saving: the server accepts a camera result counted by the experimental engine from any patient (was refused, HTTP
  400, for non-test accounts: `sessions.ts:165`); results from older app builds that report "original" are still
  accepted; an unknown engine is still refused.
- U5 Account screen: the "Motion engine" Original/Experimental control is removed; the test-account-only laptop latency
  switch stays.
- U6 Browser: a non-test patient's Try it runs the experimental engine on real video and counts; a test patient's too.
- Gates: typecheck, all tests, web build, bench, replay identity 200/200 (no tracker change), `lib/motion` unchanged.
