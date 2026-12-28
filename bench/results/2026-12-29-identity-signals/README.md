# Identity signals from the patient's own body: offline study (29 Dec 2026)

Step 1 of `docs/camera-evidence/2026-12-29_identity-safety-research-plan.md`. No app change. Script:
`bench/identity/signal-study.ts`; raw output `signal-study.txt`. Evidence: RECORDED VIDEO (63 single-person real clips;
8 takeovers in pasted composites, truth by construction). Exploratory: no pass mark was set, and nothing was tuned.

**Question:** in one-person mode, can the pose itself show the moment the camera starts following someone else?

| Signal | At a takeover (max over the next 5 frames) | Single-person clips | Separates? |
|---|---|---|---|
| Torso jump between frames | median 0.018 picture widths (0.002-0.102) | 99.9th percentile 0.131, largest 0.196 | **no**: takeovers are smoother than normal movement |
| Torso size change | median 2.4 % | 99.9th percentile 95 % | **no** |
| Bone-length ratios vs the session start | 0.15-0.38 | 38 % of ordinary frames exceed 0.2 | **no**: world landmarks are too noisy |

(Jumps across a tracking gap are excluded on both sides: the app already makes a returning person re-place.)

**What this means:** MediaPipe slides smoothly from the patient onto the other person, keeping the skeleton plausible,
so nothing in a single skeleton marks the switch. Of the approaches in the plan, **temporal association, pose-based
continuity and spatial tracking cannot work from the one-person model's output alone**. They would need a second
source of observation: the two-person model, a detector, or an appearance cue. All three conflict with one-person
mode's cost or the privacy constraint, or have already failed.

**Implication for the next milestone:** the measurable safety goal should move from "detect the switch" to
"never commit a measurement whose span cannot be verified": suspend and re-place on any doubt, verify spans with
periodic two-person checks, and validate on real two-person recordings. This is a design question for the owner
(cost vs safety), not something to tune on composites.
