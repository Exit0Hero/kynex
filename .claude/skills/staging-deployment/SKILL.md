---
name: staging-deployment
description: Private staging for PR #60: Render + Neon, password gate, visible commit, rollback, diagnostic security. Use for deploy or staging questions.
---

# Staging deployment

## When to use
Staging set-up, a failed deploy, verifying the deployed commit, rollback.

## Inputs
`render.yaml`, `docs/STAGING.md`, `artifacts/api-server/src/staging.ts`.

## Outputs
Staging URL status, deployed commit (`X-Kynex-Commit` header and the "Build" line in the test camera panel), gate check.

## Workflow
1. Never touch production or main. The owner creates accounts and enters secrets; secrets never go in chat or git.
2. Verify: no password -> 401; password -> 200; `/healthz` -> 200; commit matches `git rev-parse --short HEAD`.
3. Rollback: Render's previous deploy (free plan keeps 2).

## Mandatory validation
The four checks above after every deploy.

## Failure conditions
A public unauthenticated URL; production data in staging.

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
