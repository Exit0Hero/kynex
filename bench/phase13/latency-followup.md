# Laptop overlay latency follow-up

Based on the Phase 13 test build (7569cff, descendant of dev/kynex-integrated).
This isolated fix branch is for retesting, not a production merge. The integrated
branch is 98 commits behind the test build; a broad upstream sync is not part of
this targeted fix.

- Only experimental display smoothing gain changed; measurement filter and tracker
  outputs are untouched. No predicted or invented joints.
- Overlay expiry derives from the analyzed frame's presentation/start time rather
  than time of delivery. A result already 200 ms old is withheld from preview.
  The 33 ms foreground timer is best-effort; blocked UI cannot guarantee deadlines.
- Processing p95 is sampled locally over one-second windows; it is not physical
  motion-to-photon latency. The existing optional pose worker is selectable for
  test accounts; GPU/CPU/main-thread fallback remains unchanged. Compare on laptop.
- Synthetic 30 fps / 0.25 Hz trajectories at 1%, 2.5%, 5%, 10% of image width:
  fitted display-filter delay 91/48/27/15 ms -> 83/39/21/12 ms. At 0.5% it
  remained 104 ms. Phase 13 RMS pixels still/slow/medium/fast:
  1.49/3.42/3.93/4.70 -> 1.52/3.28/3.80/4.55.
- All nine focused tests passed; bench tests 7/7, measurement identity 2,400
  synthetic frames in four configurations, experimental engine tests 1107/1107,
  web 353 pass/12 skip. All seven package typechecks and web/API builds passed.
  Original engine package tests passed. API integration test startup blocked
  by sandbox IPC permission; full pnpm check and historical 288-recorded-replay
  identity gate are not complete. Do not merge based on this evidence alone.
- Physical laptop A/B and absolute camera-to-screen delay remain unmeasured.
  Withholding stale overlays alone is not a reduction in inference latency.
