# Body turn at each rep's peak: frozen criteria (28 Dec 2026, written before any code)

**Problem (SYNTHETIC, `docs/CAMERA_VIEW_SENSITIVITY.md`):** picture-plane measurements shrink as the body turns away
from the intended view. At the view gate's edge (front exercises up to 55 deg, side exercises from 35 deg) side bend
reads 61 %, back extension 59 %, corner stretch 61 % of the real movement on an ideal skeleton: a correct rep can read
as incomplete. 3D joint angles do not shrink on an ideal skeleton. No real recording of these exercises exists, so the
size of the problem in practice is unknown.

**Change:** record the body turn (the same value the view gate uses) at each rep's peak in `RepRecord.observations`
(`turnAtPeak`, degrees, null when unknown), and report its distribution per exercise in `eval-videos.ts`. Diagnostics
only. No gate, threshold or measurement changes; no correction of readings.

## Pass rules
- **V1:** counts (full / partial / uncertain) identical on all 65 drive-dataset clips and the synthetic ALL row identical.
- **V2:** unit tests: a rep done facing the camera records about 0 deg; the same rep done at a 40 deg turn records
  40 +- 5 deg; a rep with the turn unknown records null.
- **V3:** `pnpm check` passes.

Any later change to the gate or to readings needs its own criteria and real recordings of the affected exercises.
