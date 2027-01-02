# Living anatomical skeleton: independent visual rendering workstream

Registered 31 Dec 2026 at the owner's request. Design exploration only: **nothing is built in the patient app until the
owner approves a design.** Independent of the sprints: it does not wait for them and they do not wait for it.

## Goal
Replace the dots-and-lines skeleton with a connected, anatomically informed, articulated skeleton that helps a patient
see how their own body moves, in the look of `DESIGN.md` (medical, calm, human), not a gym, game or robot look.

## Boundary (must not change)
Camera -> pose tracking -> measurement engine -> **renderer (this workstream only)**. The renderer reads the existing
stabilised landmarks and the engine's outputs. It never changes pose models, counting, range calculations, identity
safety, confidence thresholds, smoothing, or the approved screens. A change to any of those is a separate proposal with
its own frozen criteria. `lib/motion/` stays frozen.

## What the renderer may show
| Kind | Points | Rule |
|---|---|---|
| Tracked | shoulders, elbows, wrists, hips, knees, ankles, heels, forefeet, ears/nose for the head | drawn from the measured landmark of the same frame |
| Derived (illustration) | shoulder midpoint, pelvis midpoint, neck base, trunk centreline, head orientation | drawn in a visibly different, lighter style; never presented as a measured bone or vertebra |

- Joints: central pivot, articulation ring, connection to the neighbouring segments. Shoulders and hips read as
  multi-directional, knees and elbows as hinge-like (without claiming a perfect hinge), ankles as lower leg to foot, neck
  as head relative to trunk.
- Segments: tapered, rounded, consistent proportions; shoulder girdle, trunk, pelvis, arms, legs, feet joined.
- Low confidence: fade, then hide. Never guess a position, never stretch a segment to an unseen joint. This uses the
  engine's existing confidence and presence gates; no new threshold.
- Feedback: angle arcs, neutral axes, movement direction, and form-check highlights only where an existing engine rule
  produced them. Prescribed-range marks only when a physiotherapist's limit exists ("no limit set" shows none).
  No "correct", "safe" or "good" wording. Colour changes local to the joint concerned.
- No face landmarks, no neon, nothing that covers the patient's view of the movement.

## Steps
1. **Design concepts, for approval** (outside production code): A anatomical articulated; B biomechanical with designed
   articulation rings; C anatomical with exercise-specific feedback. Mobile and PC, for standing, squat, lunge, shoulder
   raise, neck side bend and calf raise, animated from actual tracked movement data. Footage: only recordings the owner
   has the right to use, kept on this computer, never uploaded.
2. **Rendering method**: Canvas 2D, SVG and GPU compared on measured frame cost, including a real phone.
3. **Build behind a switch, default off** (after approval), with frozen criteria first.
4. **Checks before any patient sees it**: camera frame rate and end-to-end delay not worse than today, drawing rate,
   still-skeleton jitter, alignment while moving, occlusion behaviour, phone processor and graphics load, phone heat
   (physical test).

## Status
| Step | State |
|---|---|
| 1 Concepts and animated prototypes | prototypes A, B and C made 31 Dec 2026; **D "Living structure"** added the same day at the owner's request (A's connected structure, B's jointed parts, C's guidance). All four move side by side on real tracked movement, phone and computer sizes, kept outside the repository (they contain private recordings); **waiting for the owner's choice** |
| 1 Concept E "Porcelain" | added 2 Jan 2027: sculpted 3D bones on the same tracked points, solid limbs, frosted trunk, plus a quiet version where unused body parts step back. Source in `docs/design/skeleton-porcelain/`; movement data and clips stay private. Laptop (Intel graphics), phone-size picture at double resolution: 3.6 ms a frame in the middle, 4.7 ms at the 95th percentile, skeleton layer only. **Not measured on a phone**, where it would share the graphics chip with the pose model. **Waiting for the owner's choice** |
| 2-4 | not started; need the approved design |
