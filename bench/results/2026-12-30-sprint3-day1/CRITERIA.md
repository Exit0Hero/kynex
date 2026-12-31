# Sprint 3 Day 1-2: measurement stream and movement episodes (criteria frozen 30 Dec 2026, before any code)

Rows S3-1, S3-2a, S3-2b, S3-2c and S3-3 of `docs/sprint-3/ACCEPTANCE-CRITERIA.md`, made exact here. Owner's additions
(30 Dec): movement below the counting threshold is the highest priority; reuse the tracker's small-movement records where
appropriate, but the architecture must be able to measure movement **below today's detection edges** (about 37 deg squat
flexion, about 72 deg arm raise) when the measurement is reliable; measurement, counting, quality, safety and recovery
stay independent.

## Design constraints (checked by test or review)
- D-1 One engine: the stream and episodes live in `lib/motion-experimental` and read the tracker's own per-frame
  metric (no second angle calculation). Counting code paths are not changed; with switch `measurementEpisodes` off
  (default) the tracker's events and outputs are byte-identical (G1, G2).
- D-2 Independence: the episode segmenter never reads the rep state machine, and the rep state machine never reads
  episodes (unit test: episodes are identical whether or not counting is paused; counts identical with episodes on).
- D-3 Reliability, not a fixed fraction of the target: an episode is reported with values only when its excursion is
  at least 3 x the measured noise floor of that session (SD of the metric while still, with a floor of 2 deg) and
  at least 5 deg, its duration is at least the exercise's minimum rep time, and its frames are seen (required joints
  visible, no identity doubt). Smaller or unreliable movement is reported as "movement not measurable" with its reason,
  never with an invented value.
- D-4 No interpolation: values only from measured frames; a frame without a measurement is "not measured" (never 0,
  never carried forward).
- D-5 Reuse: each episode records whether it overlaps a counted rep, a partial rep, or a `small` record (link by time),
  so the report can join them; `small` and `uncertain` lists are unchanged.

## Rules (the S3 rows, exact)
| Rule | Data | Pass when |
|---|---|---|
| S3-1 | unit + 65 clips + 2,160 synthetic | every processed frame yields a value or "not measured"; interpolated flag always 0; with the switch on: 28/36 exact, count error 24, 0 false reps on the clips, and the synthetic ALL row identical |
| S3-2a | restricted synthetic people: squat knee bend 10, 15, 20, 30, 40 deg; arm raise 20, 30, 50, 70 deg; 15 and 30 fps; clean, noise, spikes, irregular; **seeds 501-540** (development on 101-140) | an episode found for at least 95 % of movements of 10 deg or more; movements under 10 deg reported, not judged |
| S3-2b | still people, 60 s, every disturbance set, seeds 501-540; identity-doubt and loss sets | at most 1 episode per 10 minutes when still; 0 episodes with values during identity doubt or loss |
| S3-2c | S3-2a sets | active-range error of found episodes: median at most 1.7 deg, p95 at most 7.5 deg (benchmark kept) |
| S3-3 (L-2) | unit | the assessment engine measures the 40 deg squat and 80 deg arm raise (and 50 / 90 deg) from episodes with "reached counting target: no" and no correctness or safety wording; L-1 stays recorded as failed |

At most two attempts per rule; a failed rule is recorded and kept. Physical confirmation on real restricted movement is
PENDING (needs volunteers or patients with consent).
