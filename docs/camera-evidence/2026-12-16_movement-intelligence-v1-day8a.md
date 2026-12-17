# Day 8A — stable observed limb selection (experimental candidate)

Parent: dec221c6aa18d64f22be657b2660fcc5400bf16b, feat/movement-intelligence-v1.
Scope: recorded-video Movement Lab orchestration diagnostics only. No new models,
dependencies, rep counting, form correction, original engine, or patient workflows.

Day 7D found uneven projected knee observability on side-view squats. Instead of
pooling left/right angles, this candidate maintains a separate lock per eligible
measurement channel. A side needs three consecutive preferences (10–250 ms,
consecutive frame IDs): exactly one observed usable side, or a shortest projected
segment at least 1.25x the other. Balanced/ambiguous observations do not select.
These are exploratory research thresholds, not proximity, anatomical depth,
clinical accuracy or correct-form criteria. No confidence calibration is implied.
The previously validated image-plane measurement rules remain unchanged.

Lock starts on the third sample, without backfill. Occlusion, missing points,
duplicates, stale or invalid frames and dropped samples cannot cause fallback or
cross-gap intervals. Context boundaries (generation, exercise, image dimensions)
begin independent runs. Front view allows shoulder abduction only; unknown and
diagonal withhold. Reports contain left/right/both observability, lock frame,
selected/unlocked/missing, alternate-only withheld, continuous interval count and
selected angle range. Invalid initial frames are reported globally even before a
context exists. No claim of actual nearer/farther limb or identified person.

Acceptance (pending local verification):
- exact parent, clean prior to apply; review upstream separately, no unreviewed merge;
- sequential pnpm check, git diff --check; original engine unchanged;
- exact-parent 288 replay JSON equality using the same ident2.mts script;
- same 12 local research clips, 60 requested samples over 8s, 150ms budget,
  original per-clip camera view; no videos or raw landmarks committed;
- all 12 completed, no stale/error frames, max model concurrency <=1, no invalid
  ordering, no unsupported view measurements, side-view knee has a lock and
  selected consecutive interval on each of the four side clips;
- accounting invariants, no cross-side substitution, aggregate delivered frames
  at least 90% of prior baseline (proposed smoke threshold, not a quality metric).
  Review per-clip coverage and latency before accepting; runtime scheduling is variable.
  Clips are allowlisted by name/path; previous report did not store video hashes.
- no Day 8B until evidence reviewed and the owner accepts; no clinical release claim.
