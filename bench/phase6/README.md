# Phase 6 recovery checks

Run `node --test bench/phase6/recovery.test.mjs` on Node 24. Set KYNEX_SELECTOR to the path of subject-continuity.ts from 5230e83 to repeat the baseline.

Five capture intervals (17–100 ms) and two torso visibility patterns yield ten generated cases per scenario. Baseline passed 10/50 and the revised selector passed 50/50. Both passed all clean returns. Only the revision passed stale batches before the lock, mismatched delivery frames after short and distant losses, and timely recovery after five seconds of incompatible observations.

The one-second rolling size check retains at most 90 samples. A noisy delivery sample can delay recovery. Missing dimensions are inconclusive and similar-sized people may still swap. These tests do not measure identification or exercise recognition accuracy. Next, verify on authorised subject-separated recordings with human-labelled occlusion boundaries and movement labels. Record false resumes and return delays on phones.
