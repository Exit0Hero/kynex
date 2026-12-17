# Day 9C — explainable joint measurement evidence (experimental candidate)

Exact parent 1da244e58e56abb4391733d9f09aaaa41798fcee.
Day 9B first run failed bicep delivery (565/645), repeat passed 36/36:
1948/2160 delivered (649 squat, 648 curl, 651 shoulder), zero errors/stale,
288 exact replay matches. Both runs retained; intermittent stalls unresolved.
No real video side handoffs observed; synthetic handoff tests only.

Per joint and side, each delivered frame has exactly one geometric availability
reason, using only observed same-frame primary image landmarks and projected
segment floor. Missing, duplicate, uncertain, nonfinite, off-frame, too short,
invalid angle, invalid primary and out-of-order remain explicit. Availability
is not a measurement claim; selection and continuity remain separate.

Adaptive epochs now record compatible vs unknown raw orientation on selected
samples only. Existing selection, continuity, jump and classifier rules are
otherwise unchanged. Grades describe only observed research evidence, not
statistical confidence or clinically validated precision. Existing >=50%
accepted coverage and >=3 consecutive sample gate is required. Qualified
epochs with unknown orientation, incomplete observed coverage, discontinuity,
withheld angular jump or occlusion end are limited; inadequate, invalid or
identity-withheld epochs are withheld. Otherwise supported. No pooling across
epochs or sides. Channel grade is best observed epoch, not whole-clip quality.
No angle imputation, clinical feedback, patient rep or correction changes.
Shoulder category remains orientation/visibility diagnostics only.

Acceptance: focused tests, full pnpm check, exact 288 replays against Day 9B,
same 36 video recordings compared to accepted Day 9B retest while retaining
Day 9A and Day 8E gates. >=90% delivery for each category vs both prior runs;
prior fixed primary evidence and adaptive intervals preserved; new grade,
reason and count invariants. Grades reported descriptively; no minimum
supported-rate target before independent ground truth. No main merge or
new dependency. Original engine unchanged.

## Recorded-video readiness remediation
Cold-start diagnostic matched Day 9B (399/480) and Day 9C (402/480). A separate prepared Day 9C diagnostic delivered 480/480 with zero reported processing errors. First MediaPipe calls sometimes took several seconds. Preflight clones the first decoded frame, runs the same planned inference, excludes its observations and counters, then resets the evidence generation without reloading already required models. Setup/preflight latency is separately visible; untriggered models may still be cold. This is experimental recorded-video analysis only, not live/patient camera or clinical accuracy. Full repository, exact 288 replay, and the unchanged 36-video gate remain required. Historical cold failures are retained; a readiness-enabled application has a different startup protocol.
