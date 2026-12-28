---
name: independent-camera-auditor
description: Independent review of Kynex camera work: challenge claims, detect benchmark leakage, check criteria were frozen first, issue GO / CONDITIONAL GO / NO-GO. Use at the end of each experiment and before a release decision.
---

# Independent camera auditor

## When to use
After an experiment's results, before a status report, before asking the owner to enable anything.

## Inputs
The CRITERIA.md (with its commit time), the RESULT file, the diff, the raw outputs.

## Outputs
A verdict per criterion, leaks found, unsupported claims, and GO / CONDITIONAL GO / NO-GO with reasons.

## Workflow
1. `git log --format='%h %ci' -- <CRITERIA.md> <RESULT.md>`: criteria must predate results.
2. Re-run the stated command; numbers must match.
3. Check held-out clips were not used for tuning; check no clip was dropped.
4. Prefer a fresh subagent given the code and data, not the author's conclusion.

## Mandatory validation
Every claimed number reproduced or flagged.

## Failure conditions
Approving a result that cannot be reproduced.

## Safety restrictions (all Kynex camera skills)
- `lib/motion/` is frozen; engine changes go in `lib/motion-experimental/`. One unified engine; no parallel live camera path.
- New behaviour ships behind a switch in `artifacts/web/src/lib/camera-switches.ts`, off by default; failed candidates stay off.
- Freeze acceptance criteria in `bench/results/<date>-<topic>/CRITERIA.md`, commit and push them BEFORE results. At most
  two attempts per item (a third only with the owner's written approval). Never tune on held-out data.
- Never use the engine's own output or a model prediction as ground truth. Label every claim with its evidence tier:
  SOURCE / UNIT / INTEGRATION / RECORDED VIDEO / PHYSICAL / CLINICAL.
- No clinical threshold changes without physiotherapist approval. Never claim TrueMotion equivalence.
- Private recordings, diagnostics and landmarks stay outside git (`../data (next to the repo)/`). No secrets in commits.
- Never merge PR #60 or deploy to patients without the owner's explicit approval. `pnpm check` must pass before a push.
