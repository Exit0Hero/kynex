# Regional depth reliability: Stage 1 findings (branch feat/regional-depth-reliability from 4ee1422)

**Status: STOPPED before criteria and implementation.** The frame-by-frame evidence does not support a regional (single-leg) 3D withholding candidate. No code or criteria were changed. The flip-handling candidate stays preserved separately at `feat/anatomical-reliability-v2` (c883a1f), rejected for integration.

Inputs: Multi-View squat videos (dev subjects 1–2; front, side and diagonal), phone retest squat (run 1) and lunge (run 3). Engineering classes only; no ground truth.

Tools (`bench/datasets/tools/benchmark/`):
- `leg-depth-classify.mts`;
- `thigh-knee-correlation.mts`;
- per-bone data from `anatomy-baseline.mts`.

## 1. Leg world bone-length discontinuities (thigh, shank) by cause, per minute

Classes are assigned in order: whole-body flip, then L/R swap, occlusion, rapid movement, isolated depth, other.

| Group | Stage | Flip | Swap | Occlusion | Rapid | **Depth** | Other |
|---|---|---|---|---|---|---|---|
| squat front | model | 0 | 0 | 0 | 3.8 | 1.0 | 0 |
| squat side | model | 3.8 | 1.1 | 4.3 | 4.3 | **0** | 0 |
| squat diagonal | model | 0 | 0 | 0 | 1.4 | 0 | 0 |
| phone squat | model | 23.0 | 0 | 0 | 0 | **0** | 0 |
| phone lunge | model | 14.2 | 0 | 1.1 | 0 | **0** | 0 |
| phone squat | smoothed | 0* | 0 | 0 | 10.5 | 0 | 0 |
| phone lunge | smoothed | 0* | 0 | 1.1 | 10.4 | 0 | 0 |

*After smoothing, the smoothed torso no longer reverses, so flip residue is classified as "rapid". These are the smoother's interpolation through flips, the mechanism the flip candidate addresses.

Isolated single-leg depth discontinuities are essentially absent. In the phone squat and lunge, the leg discontinuities are whole-body flips.

## 2. What remains after the flip candidate (why its AR2 failed for squat and lunge)

Per-bone live world CV (base → flip candidate):

| Group | Bone | CV | Jumps/min |
|---|---|---|---|
| squat side | far heel (ankle–heel) | .505 → .427 | — |
| phone squat | thigh R | .113 → .100 | 0 |
| phone lunge | thighs | .11–.125 → .094–.110 | ≤ 0.5 |

Two mechanisms, neither a regional discontinuity:

1. **Far-side heel in side view.** Unstable, but **no exercise reads world heel or foot-index coordinates**. Calf raise heel gap, toe-over-knee and "heels lifting" all use image coordinates (`exercises/lower.ts`, `spine.ts`). Withholding the heel's world estimate would change a metric and no movement result.
2. **Continuous, posture-dependent thigh length.** Thigh world length correlates with knee flexion within a sequence (r, standing torso only):

   | Sequence | Left | Right |
   |---|---|---|
   | phone squat | .68 | .89 |
   | phone lunge | .33 | .53 |
   | Multi-View squats | −.12 to .67 | |

   This is monocular depth ambiguity varying with pose (cf. Nie et al., ICCV 2017), not a discontinuity. Withholding cannot remove it without withholding most of each movement. Fixed-length normalisation and symmetry forcing are excluded by the task.

## 3. Additional constraint found

Squat knee flexion is `mean(left, right)`, and `mean` drops a missing side (`exercises/helpers.ts`). Withholding one leg's world joints would therefore silently switch the squat to a single-leg measurement, unless the tracker also withholds the bilateral assessment. Any future regional candidate must include that tracker change, and the 288 replays.

## Recommendation (owner decision)

- No evidence-supported regional improvement among the proposed directions. Not implemented.
- The flip candidate's AR2 failures in squat and lunge come from mechanisms 1 and 2, which no discontinuity handling can meet as AR2 is frozen.
- Possible next work, each needing its own frozen criteria:
  - (a) An evaluation-only comparison of aspect-corrected image-plane knee angle against world angle in views where the movement plane faces the camera. Not a substitution.
  - (b) Independent reference data (rep counts or goniometry) to judge whether the posture-dependent bias matters for counting.
