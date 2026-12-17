# Day 8E — cross-exercise evidence audit (experimental candidate)

Exact parent 6905a68ee5b4fea67f7106c514ac1e67a2716a35, synchronized fork
and original integration branch. Upstream main remains divergent; no merge.

Day 8D smoke gate: 622/720 delivered vs 621 prior, zero errors/stale, 288
exact replay matches. Stable clip-label agreement: front-or-back 165/181,
side 125/221, diagonal 26/220 (2 mismatches, 192 abstentions). These are
clip-level labels, not calibrated per-frame ground truth. Median per-clip
latency 50.9 vs 49.7 ms; cold-start loss remains (15/60 first clip).

The existing orientation classifier and all engine decisions are retained.
This change exposes paired hip/shoulder angle-band counts, separate boundary
pair counts, one/both boundary abstentions, valid-pair and unavailable counts,
mean/max disagreement, and raw known orientation withheld by temporal
qualification. Only geometry with valid ordered primary observations is
counted. No threshold tuning using these same clips, no auto-view promotion,
no diagonal ROM, no front/back identity claim.

Cross-exercise synthetic coverage tests exercise all 25 registered IDs,
four operator views, both sides, and independent context/occlusion tests on
12 available proxy profiles. Unsupported profiles remain unsupported.
Synthetic complete geometry tests signal behavior, not actual performance
on exercise recordings. New real-video validation beyond the existing squat
clips requires locally reviewed exercise/view labels and research-authorized
recordings. Do not infer labels from arbitrary filenames or treat patient
data as test data. No clinical or accuracy claim.

Acceptance: focused suite, pnpm check, exact 288 replay comparison to Day 8D,
same 12 local videos, earlier gate invariants and new pair accounting.
Collect a local filename inventory (no video uploads) to select a separate
cross-exercise benchmark; the additional real-video evidence is still pending.
