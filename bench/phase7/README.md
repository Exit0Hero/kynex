# Phase 7 movement patterns

The experimental live camera emits movement-pattern diagnostics after the start gate. Offline replay returns movementPatterns on the supplied poses, without the live gate or smoothing. Neither path uses the prescribed exercise to infer the pattern. No extra model, stored images, feedback, automatic switching or changes to scoring. Times follow the input pose clock. Degrees are observed estimates of knee bend, upper-arm elevation or elbow bend. They have no independent angle validation.

Run `node --test bench/phase7/pattern.test.mjs` and `node bench/phase7/stress.mjs` with Node 24 at repository root. The fixture tests cover four patterns, 105 clean cycles, interruptions, confounders and an intentionally mismatched replay selection.

The stress script uses seed 831 and 216 generated sequences of squats and lateral raises across six sampling rates, three speeds and six perturbation settings. An event must span an unused reference peak and have the right pattern and side. Of 930 full cycles, 819 matched, including 155/155 clean and 99/155 combined. Another 398 events matched non-full movements. Pattern recognition does not imply completion. No wrong labels or unmatched events occurred in this restricted matrix. Repeated variants share trajectories and cannot estimate real-world accuracy.

Limitations include full-body visibility requirements, a single moving arm for raises and curls, quiet arms for squats, camera tilt, similar movements and depth uncertainty. Incomplete cycles produce no decision. Next test authorised human-labelled sessions including unknown movements, mixed exercises, limited range, bystanders and cropped views. Measure abstentions, false assignments and phone latency before enabling any coaching use.
