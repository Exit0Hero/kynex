# Phase 9 recognition and peak reliability

The experimental camera and replay now have independent diagnostic rules for 11 of the 25 prescribed exercises. Pattern events do not change patient coaching, scoring or exercise selection. Both the rule count and the synthetic scores are distinct from TrueMotion capability coverage.

New patterns are hip abduction, hip extension, marching, hamstring curl and forward lunge. The rules use pelvis-relative thigh and shin directions, observed leg length, the stance leg and ankle spacing. A lunge label describes a staggered bent-knee pattern. The leading leg alone does not establish the direction of the step. A knee lift may also resemble a balance exercise. Full visibility, quiet arms and a standing return are required. Chair-supported positions, moving arms, limited range and mixed movements may yield no result.

The diagnostic peak now needs two observations within 200 ms and 12 degrees. Peak angle and phase times are withheld without support or after a visibility gap. This can underestimate very fast peaks. Squat events include left minus right knee flexion at the supported peak, rounded in degrees. This estimate is limited to accepted symmetric squat patterns, so it must not be used to screen for asymmetry. No clinical thresholds or recommendations are added.

## Reproduce from the repository root on Node 24

- Run `node --test artifacts/web/src/lib/*.test.ts bench/phase{1,2,3,4,6,7,8,9}/*.test.mjs` in Bash.
- Run `git show 76d48f2:artifacts/web/src/lib/movement-pattern.ts > /tmp/kynex-phase8.ts` and `node bench/phase9/compare.mjs /tmp/kynex-phase8.ts` to reproduce legs.json.
- Run `node bench/phase7/stress.mjs` to reproduce results.jsonl.

The new generator varies side and camera yaw across three paired pace, size and frame-rate settings. Seed 91 adds 4% random frame drops and Gaussian world-coordinate noise with standard deviations of 4 mm on x/y and 8 mm on z. On each set, the previous detector was silent on all 90 new cycles. The revised one matched the expected pattern and side once per cycle. Both stayed silent on 72 controls per set. Existing generated squat and lateral raise results remained identical at 868 of 930 full cycles. Repeated trajectories are dependent and omit camera inference errors.

Next test unknown actions, supported variations and competing exercises on permission-cleared subject-separated recordings. Independently label sides, phase boundaries and peak angles. Verify phone performance and feedback timing before promoting these diagnostics.
