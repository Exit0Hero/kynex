# P7.7 regional-assisted wrist checking (protocol registered first; recorded development streams; 10 seeded schedules)

| Stream | Frames x schedules | Injected wrist errors | B accepted (guard) | R accepted (hand check) | B+R accepted | Injected with a hand on that side | R false rejections (clean wrists) | B false rejections | Identity errors (R side != clean side) | R overhead per frame |
|---|---|---|---|---|---|---|---|---|---|---|
| R (attempt 1), squat (5 fps) | 65 x 10 | 60 | 78.3% | 25.0% | 23.3% | 75.0% | 4.0% | 0.4% | 40 / 900 | 6.8 µs |
| R (attempt 1), dance (30 fps) | 120 x 10 | 122 | 2.5% | 18.9% | 0.8% | 82.0% | 12.7% | 7.9% | 370 / 1800 | 7.3 µs |
| R2 (attempt 2), squat (5 fps) | 65 x 10 | 60 | 78.3% | 43.3% | 41.7% | 56.7% | 4.0% | 0.4% | 30 / 690 | 9.6 µs |
| R2 (attempt 2), dance (30 fps) | 120 x 10 | 122 | 2.5% | 100.0% | 2.5% | 0.0% | 0.0% | 7.9% | 0 / 0 | 8.1 µs |

Attempt 2 (after attempt 1 failed): same 0.35 threshold (not re-tuned); adds the graph's own 40 px hand-size rule and requires an unambiguous side (the other elbow fits at least 1.5x worse).
Registered pass condition: R acceptance <= 50% of B's on the same streams AND R false rejections <= 2% of clean wrists AND no identity errors. Repetition precision / recall: not applicable on these streams (no wrist-driven repetition exercise in the recorded data); not measured.

Verdict per stream: R (attempt 1), squat (5 fps): FAIL (R/B acceptance 0.32, false rejections 4.0%, identity errors 40); R (attempt 1), dance (30 fps): FAIL (R/B acceptance 7.67, false rejections 12.7%, identity errors 370); R2 (attempt 2), squat (5 fps): FAIL (R/B acceptance 0.55, false rejections 4.0%, identity errors 30); R2 (attempt 2), dance (30 fps): FAIL (R/B acceptance 40.67, false rejections 0.0%, identity errors 0).
## Conclusion

Both attempts FAIL the registered criteria; the mechanism stays out of the app (it was evaluated offline only and never
wired in). Useful finding: at 5 fps the jump guard misses 78% of injected wrist errors and the hand model's wrist would
catch most of them (attempt 1 accepts 25%), but side assignment without the wrist is not reliable enough: 4% of clean
wrists falsely rejected and 30-40 identity mismatches per 700-900 assignments on the squat clip. On the dance clip the
hands are too small (< 40 px) for the check to apply at all. "Identity errors" compare with the clean stream's Phase 6
attachment, which is itself a model-based reference, not ground truth. The Phase 5 E1 criterion remains "not a full pass".
