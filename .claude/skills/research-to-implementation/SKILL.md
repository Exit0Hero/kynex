---
name: research-to-implementation
description: Turn papers, docs and public material into Kynex hypotheses with licence, cost and measurable experiments. Use when a source suggests a technique.
---

# Research to implementation

## When to use
A paper, model or library looks useful (filters, trackers, temporal models, datasets).

## Inputs
The source; `docs/CAMERA_REFERENCE_REGISTER.md`.

## Outputs
A register row (source, version, finding, applicability, limitation, licence, proposed experiment, benchmark) and, if
worth it, a frozen CRITERIA.md.

## Workflow
1. Primary source only; record version and date read.
2. Licence first (non-commercial and AGPL are excluded for the product).
3. Browser cost: a model too slow on the owner's phone is out regardless of accuracy.
4. Public TrueMotion material describes outcomes, not internals; never copy proprietary designs; mind patents
   (US 12,141,916 B2).

## Mandatory validation
A measurable experiment with criteria, or a recorded reason not to proceed.

## Failure conditions
Adopting a model because it is newer.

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
