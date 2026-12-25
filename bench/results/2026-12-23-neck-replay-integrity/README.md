# Neck replay integrity and practice parity — 23 Dec 2026

Base: 9f4af3a (PR #60). The previously accepted picture corroboration and head-height checks are preserved.
No new pose-model, measurement, target, cycle, calibration or real-patient framing setting was introduced.

- Count and event replays preserve the original disputed values in the reference TSVs. Own-neck-10 (6 vs 4),
  own-neck-8 (genuine glances outside the prescribed-turn comparison), and the uncertain towel-assisted side bend
  are report-only, not silently reset to zero or included in accuracy.
- When evaluating the private clips, pass the versioned label TSV (the optional final argument of eval-videos.ts).
  The JSON carries the reference count and reason; score-events requires an annotation manifest matching precisely
  the remaining scored IDs. Independently resolve report-only rows before changing their status.
- Timed event scoring separately reports known-side matches, wrong/missing sides, and full/partial errors. A synthetic
  two-record fixture through both CLIs verified exclusion while retaining placement refusal reporting.
- Seven new simulated tracker regressions: alternating turns count 2 left and 2 right in both framings; four depth-only
  false turns and four head-circle movements in each mode become uncertain, not counted. Torso framing refuses cropped
  chest-up poses. This tests already accepted rules; it is not an independently measured neck ROM evaluation.
- Practice consumes the same account-aware head framing and uses head placement and subject continuity only for
  approved test-account rotation and side bend. Existing setup lines reuse the prescribed placement guidance.
  All other exercises and account types retain their current options. Practice stays unsaved, including the existing
  alternating-pair display convention; one tracker rep is one direction out and back.

## Validation
- Typechecks, web and API production builds: pass (pinned MediaPipe Full checksum verified).
- Original motion: 41 pass. Experimental motion: 1,238 pass, 1 skipped. Web: 530 pass, 12 skipped. API: 221 pass.
- Phase checks: 144 pass. Bench tests: 21 pass; bench typecheck clean.
- Replay identity: 288/288 identical against the actual previous PR head, no engine-source changes.
- No new private recordings or physical-device tests were accessible here. Existing recorded-video observations,
  including the rejected Face Landmarker and adaptive-neutral candidates, remain in the earlier false-rep report.
  Fresh independent annotations, side-bend ROM reference, and live chest-up phone checks are still required
  before enabling head framing for real patients.
