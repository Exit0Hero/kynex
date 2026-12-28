# Assessment coverage: frozen acceptance criteria (28 Dec 2026, written before any code)

Directive "Kynex Movement Intelligence Engine", engines 9 and 11: every session must say how much of the time the
camera could actually assess the movement, and why not when it could not. The tracker already knows this frame by
frame (`TrackerStatus`: placing, not-visible, wrong-view, calibrating, ready, active, holding) but throws it away;
`SessionResult` only keeps `visibleRatio` (share of frames) and `activeSeconds`.

**Baseline (this commit's parent, 45158cf, re-run today):** 36 labelled clips 28/36 exact, total |count error| 24,
0 false reps on 13 negative clips (`eval-videos.ts`, GPU Full landmarks, default switches); synthetic 2,160 sequences
precision 100.0, recall 98.8, full ok 90.5, peak err 2.9 / 11.5 deg.

**Change:** `SessionResult.coverage` (optional, additive): milliseconds spent in each tracker status, plus
`untracked` (time with no pose frame at all: the part of any frame-to-frame interval beyond 200 ms), the number of
tracking gaps (>= TRACKING_GAP_MS) and re-acquisitions, and `assessableShare` = (ready + active + holding) / total.
Engineering diagnostics only: not shown to patients, no clinical meaning, no threshold.

## Pass rules (all must hold)

- **C1 (consistency):** on every replayed clip (all 56 in the drive-dataset map), the coverage buckets add up to
  `endedAt - startedAt` exactly (integer ms, same clock as the frames).
- **C2 (no behaviour change):** every clip's full / partial / uncertain counts are identical to the baseline, and the
  synthetic summary row is identical.
- **C3 (unit):** tests show each status bucket filled by a frame sequence that produces it, a gap counted as
  `untracked` + one tracking gap, and a re-acquisition counted.
- **C4:** `pnpm check` passes.

Two attempts at most. If it fails, it is not used.
