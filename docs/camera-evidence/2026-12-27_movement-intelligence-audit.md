# Movement intelligence audit (27 Dec 2026)

PR #60. Evidence tiers are labelled in each section.

**Scope:**
- no clinical threshold was set or changed;
- no new model was added and no second camera engine;
- the failed speed optimisation stays off;
- patient identity remains an **unresolved safety blocker**.

## 1. Exercise library (SOURCE)

**How the table is made:**
- generated from the engine itself: `node bench/camera/audit/exercise-rules.ts`;
- 36 definitions: 25 in use, plus 11 inactive (no recordings, owner rule).

**Every exercise is marked `calibration: "draft"`.**
- The targets were written by the developers from typical adult ranges, given as context in each definition's
  `reference`.
- None has been reviewed by a physiotherapist, none has been checked against a goniometer, and none is "lab-tested".
- A clinician can already override any target per exercise without code (`ExerciseOverrides`), and per patient by
  range level (reduced 60 %, standard, advanced 120 %).

**How the shared levels work:**
- *Movement seen from* is the level where the engine starts following a movement (35 % of the way to the target).
- *Attempt from* is the level where a movement becomes a recorded attempt (50 %).
- *Counts from* is the level where an attempt counts as reaching range (85 %).
- The three fractions are shared engine defaults, not per-exercise clinical choices.
- *Hold* is how long the top must be held.
- *Extra checks* are engineering confirmations: the picture must agree with the angle, the feet must stay planted, and
  so on.

| Exercise | In use | View | Measured (landmarks) | Rest → target | Movement seen from | Attempt from | Counts from | Hold | Extra checks before counting | Form checks |
|---|---|---|---|---|---|---|---|---|---|---|
| Neck rotation | yes | front | Neck rotation (nose, Ear, Shoulder) | 0 → 50° | 17.5° (35 %) | 25° (50 %) | 42.5° (85 %) | none | corroborated; min 0.7 s | shoulders-turning (minor) |
| Neck side bend | yes | front | Lateral flexion (nose, Ear, Shoulder) | 0 → 35° | 12.3° (35 %) | 17.5° (50 %) | 29.8° (85 %) | none | corroborated; min 0.7 s | shoulder-hike (minor); head-turning (minor) |
| Chin tuck | yes | side | Head retraction (nose, Ear, Shoulder, Hip) | 0 → 3 cm | 1 cm (35 %) | 1.5 cm (50 %) | 2.6 cm (85 %) | 1.5 s at the top | none; min 0.9 s | looking-down (minor) |
| Shoulder flexion (front raise) | yes | side | Shoulder flexion (Shoulder, Elbow, Wrist, Hip) | 30 → 150° | 72° (35 %) | 90° (50 %) | 132° (85 %) | none | none | elbow-bent (minor); leaning-back (minor) |
| Shoulder abduction (side raise) | yes | front | Shoulder abduction (Shoulder, Elbow, Wrist, Hip) | 30 → 150° | 72° (35 %) | 90° (50 %) | 132° (85 %) | none | none | elbow-bent (minor); trunk-side-lean (minor) |
| Elbow curl | yes | front | Elbow flexion (Shoulder, Elbow, Wrist, Hip) | 155 → 55° | 120° (35 %) | 105° (50 %) | 70° (85 %) | none | none | elbow-drifting (minor) |
| Shoulder shrug | yes | front | Shoulder elevation (nose, Ear, Shoulder) | 0 → 3 cm | 1 cm (35 %) | 1.5 cm (50 %) | 2.6 cm (85 %) | 0.7 s at the top | none; min 0.7 s | trunk-side-lean (minor) |
| Standing forward bend (toe reach) | yes | side | Hip flexion (Shoulder, Hip, Knee, Ankle, Index, FootIndex, Heel) | 15 → 90° | 41.3° (35 %) | 52.5° (50 %) | 78.8° (85 %) | 0.8 s at the top | none; min 1.2 s | knee-bent (minor) |
| Standing side bend | yes | front | Lateral trunk flexion (Shoulder, Hip, Knee, Ankle) | 0 → 30° | 10.5° (35 %) | 15° (50 %) | 25.5° (85 %) | none | none; min 0.8 s | knees-bent (minor); twisting (minor) |
| Standing trunk rotation | yes | front | Trunk rotation (Shoulder, Hip) | 0 → 40° | 14° (35 %) | 20° (50 %) | 34° (85 %) | none | none; min 0.8 s | hips-turning (minor) |
| Standing back extension | yes | side | Trunk extension (Shoulder, Hip, Knee, Ankle) | 0 → 20° | 7° (35 %) | 10° (50 %) | 17° (85 %) | none | none; min 0.8 s | knee-bent (minor) |
| Bird dog | yes | side | Limb extension (Shoulder, Hip, Elbow, Knee) | 100 → 160° | 121° (35 %) | 130° (50 %) | 151° (85 %) | 1.5 s at the top | none; min 1.2 s | back-not-flat (minor) |
| Glute bridge | yes | side | Hip extension (Shoulder, Hip, Knee, Ankle) | 125 → 165° | 139° (35 %) | 145° (50 %) | 159° (85 %) | 1.5 s at the top | none; min 1.2 s | heel-lift (minor) |
| Straight leg raise | yes | side | Hip flexion (Shoulder, Hip, Knee, Ankle) | 5 → 55° | 22.5° (35 %) | 30° (50 %) | 47.5° (85 %) | none | none; min 0.9 s | knee-bent (major) |
| Sit to stand | yes | side | Knee extension (Shoulder, Hip, Knee, Ankle) | 100 → 165° | 122.8° (35 %) | 132.5° (50 %) | 155.3° (85 %) | none | none; min 0.9 s | pushing-on-legs (minor) |
| Squat | yes | front | Knee flexion (Shoulder, Hip, Knee, Ankle) | 168 → 100° | 144.2° (35 %) | 134° (50 %) | 110.2° (85 %) | none | corroborated, tracked-cycle, rest-adapt 20; min 0.9 s | knee-valgus (major); trunk-side-lean (minor) |
| Standing hip abduction | yes | front | Hip abduction (Shoulder, Hip, Knee, Ankle) | 4 → 28° | 12.4° (35 %) | 16° (50 %) | 24.4° (85 %) | none | none; min 0.7 s | trunk-side-lean (minor); knee-bent (minor) |
| Standing march (hip flexion) | yes | front | Hip flexion (Shoulder, Hip, Knee, Ankle) | 12 → 75° | 34.1° (35 %) | 43.5° (50 %) | 65.6° (85 %) | none | none; min 0.4 s | trunk-side-lean (minor) |
| Standing hip extension | yes | side | Hip extension (Shoulder, Hip, Knee, Ankle) | 2 → 18° | 7.6° (35 %) | 10° (50 %) | 15.6° (85 %) | none | none; min 0.7 s | leaning-forward (minor); knee-bent (minor) |
| Forward lunge | yes | side | Knee flexion (most bent knee) (Hip, Knee, Ankle) | 165 → 100° | 142.3° (35 %) | 132.5° (50 %) | 109.8° (85 %) | none | corroborated, rest-adapt 20; min 0.7 s | knee-past-toes (minor); leaning-forward (minor) |
| Calf raise | yes | side | Ankle rise (heel-lift proxy) (Knee, Ankle) | 0 → 3.5 cm | 1.2 cm (35 %) | 1.8 cm (50 %) | 3 cm (85 %) | 0.4 s at the top | corroborated; min 0.7 s | knee-bent (minor) |
| Seated knee extension | yes | side | Knee extension (Shoulder, Hip, Knee, Ankle) | 100 → 165° | 122.8° (35 %) | 132.5° (50 %) | 155.3° (85 %) | 1.5 s at the top | none; min 1 s | leaning-back (minor) |
| Standing hamstring curl | yes | side | Knee flexion (Shoulder, Hip, Knee, Ankle) | 168 → 90° | 140.7° (35 %) | 129° (50 %) | 101.7° (85 %) | none | none; min 0.8 s | thigh-swinging (minor) |
| Single-leg balance | yes | front | Foot lift (Shoulder, Hip, Knee, Ankle) | – | – | – | – | >= 4 for 30 s | none | trunk-side-lean (minor) |
| Forearm plank | yes | side | Body line (Shoulder, Elbow, Hip, Knee, Ankle) | – | – | – | – | >= 160 for 30 s | none | hips-sagging (major); hips-piking (minor) |
| Squats on a foam pad | no (inactive) | front | Knee flexion (Shoulder, Hip, Knee, Ankle) | 168 → 100° | 144.2° (35 %) | 134° (50 %) | 110.2° (85 %) | none | corroborated, tracked-cycle, rest-adapt 20; min 0.9 s | knee-valgus (major); trunk-side-lean (minor) |
| Ball squats | no (inactive) | side | Knee flexion (Shoulder, Hip, Knee, Ankle) | 168 → 100° | 144.2° (35 %) | 134° (50 %) | 110.2° (85 %) | none | rest-adapt 20; min 0.9 s | none |
| Wall push-ups | no (inactive) | side | Elbow flexion (Shoulder, Elbow, Wrist) | 165 → 95° | 140.5° (35 %) | 130° (50 %) | 105.5° (85 %) | none | none; min 0.9 s | none |
| Glute lifts on all fours | no (inactive) | side | Hip extension (Shoulder, Hip, Knee) | 90 → 170° | 118° (35 %) | 130° (50 %) | 158° (85 %) | 0.5 s at the top | none; min 1 s | none |
| Lower trapezius against the wall with a band | no (inactive) | front | Arm raise (Shoulder, Elbow, Hip) | 40 → 150° | 78.5° (35 %) | 95° (50 %) | 133.5° (85 %) | none | none; min 1 s | none |
| Lower trapezius on the ball | no (inactive) | side | Arm raise (Shoulder, Elbow, Hip) | 70 → 150° | 98° (35 %) | 110° (50 %) | 138° (85 %) | 0.5 s at the top | none; min 1 s | none |
| Lat pull-downs with a light band | no (inactive) | side | Arm to trunk (Shoulder, Elbow, Hip) | 90 → 15° | 63.8° (35 %) | 52.5° (50 %) | 26.3° (85 %) | none | none; min 1 s | none |
| Rows with a band | no (inactive) | side | Arm to trunk (Shoulder, Elbow, Hip) | 90 → 25° | 67.3° (35 %) | 57.5° (50 %) | 34.8° (85 %) | none | none; min 1 s | none |
| Side walking | no (inactive) | front | Ankle gap (Hip, Knee, Ankle) | 28 → 58 cm | 38.5 cm (35 %) | 43 cm (50 %) | 53.5 cm (85 %) | none | rest-adapt 10; min 0.7 s | none |
| Corner stretch | no (inactive) | side | Lean forward (Shoulder, Hip, Ankle) | – | – | – | – | >= 12 for 10 s | none | none |
| Hamstring stretch with a belt | no (inactive) | side | Hip angle (Shoulder, Hip, Knee, Ankle) | – | – | – | – | <= 110 for 10 s | none | knee-bent (minor) |

**Missing form rules.** These are seen in the owner's recordings or are standard for the movement. They are candidates
only, for the physio to accept or reject, with limits set by them:
- **Forward lunge:**
  - foot spacing and back-knee height: both measurable, but with no rule;
  - front-knee inward collapse;
  - a feet-together, squat-like movement counted as a lunge (seen once).
- **Calf raise:**
  - ankle rolling outwards;
  - holding a support;
  - bent knees (flagged only; it does not stop a count).
- **Shoulder flexion and abduction:**
  - shoulder hiking (shrugging) and trunk lean on flexion: only leaning back is checked now;
  - both arms together where one is prescribed.
- **Neck rotation and side bend:** the shoulder checks exist. Head circles produce side-bend partial attempts (see 3).
- **Squat:**
  - heels lifting;
  - forward trunk lean: only sideways lean is checked;
  - depth asymmetry.
- **Glute bridge:** pelvis dropping on one side.
- **Straight leg raise:** opposite leg lifting.
- **Plank:** head and neck position.
- **Inactive 11:** most have no form check at all (column "none").

## 2. Separate outcomes (SOURCE and UNIT)

All live inside the one engine (`lib/motion-experimental/src/tracker.ts`).

| Outcome | Where the engine keeps it | Saved with the session | Shown to the patient |
|---|---|---|---|
| Movement detected | **new 27 Dec:** `small[]`: started (35 %) but never an attempt: too small, too quick, or a step | **new:** `capture.small` | not shown (see 5) |
| Repetition attempted | every rep record (reached 50 %): completed, completed-deviation or partial | reps with classification | the counter and the "seen" line |
| Prescribed range achieved | `analysis.movement.reachedFull` (progress ≥ 85 % of the range level) | per rep `reached` | "go a little further" tip; end card "furthest movement … %" |
| Required hold achieved | `analysis.movement.heldEnough` (`heldMs` ≥ `holdMs`) | per rep `heldMs` | "hold the top a little longer" (**fixed today**) |
| Movement quality acceptable | `faults[]` empty; `quality` score | per rep faults | coaching cue and red joints |
| Compensation detected | the same `faults[]` (trunk lean, shoulder hike, hips turning …) | the same | the same |
| Insufficient tracking confidence | `uncertain[]` with `uncertainReason`; low-reliability frames flagged per rep | `capture.unconfirmed` (26 Dec) | "N not confirmed by the camera" |
| Repetition completed | `full` (range reached, hold met, confirmed); form does not un-count (FIX-09) | `repsFull` | the counter |

**Gaps:**
- Before today, *movement detected* was not recorded. It is now, with tests: `tracker.test.ts` "small movement".
- Quality and compensation share one list. Which checks count as "compensation" is a labelling question for the physio.
  The engine can carry a category once it is agreed.

## 3. Owner's recordings: observed vs measured vs decided (RECORDED VIDEO, PHYSICAL)

**How the per-movement lists are made:**
- run on the patient path with `MOVES=` in `eval-videos.ts`;
- landmarks MediaPipe Full;
- lists are outside git;
- "Observed" is the owner's count, except for neck clips, which are Claude's frame-strip labels: a development
  reference only.

**Causes:**
- **M** = camera measurement error;
- **T** = clinical threshold limitation (draft target);
- **Q** = missing movement-quality rule;
- **F** = framing or recording;
- **OK** = correct decision.

| Recording | Observed | Measured (peaks) | Decided | Cause |
|---|---|---|---|---|
| Shoulder flexion, correct (own-ex-4) | 9 raises | 92–120° (frames show 110–120°) | 9 attempts, 0 counted (counts from 132°) | **T** |
| Shoulder abduction, correct (own-ex-6) | 4 raises, both arms | 95–122° | 8 attempts, 0 counted | **T** (elbows bent on frames: possible **Q**) |
| Shoulder abduction, wrong (own-ex-5) | 0 | 95–122° | 12 attempts, 0 counted, 2 elbow-bent flags | OK. The fault itself was not named by the owner. |
| Neck side bend (own-neck-3, -4) | 6 + 6 tilts | 21–28° (video shows about 30–40°) | 7 attempts, 0 counted (counts from 29.8°) | **T**, plus **likely M**: the angle reads about 5–10° low against the video |
| Neck rotation, re-recorded (own-neck-9, -10) | 6 + 6 (the second is disputed: video shows 4) | 39–63° | 2 and 3 counted, 1 attempt | **F**: hips at the frame edge, 70 % of frames usable; 5 of 6 with head framing (not enabled) |
| Neck, sitting and glancing (own-neck-8) | no exercise | 38–46° | rotation 3 counted, 4 attempts | ambiguous: real glances are real rotations |
| Head circles (own-neck-12) | 0 | – | rotation 7 unconfirmed, 0 counted; **side bend 3 attempts** | OK for counting. **Q**: circles shown as "seen · not full range yet". |
| Body turn in chair, shrugs (own-neck-5 to -7) | 0 | spikes up to 350 % of target | 0 counted; spikes rejected as too quick or unconfirmed | OK |
| Lunges, correct (own-ex-9) | 8 | 59–69° knee | 7 counted | OK (the video ends during the 8th) |
| Lunges, wrong (own-ex-1) | 0 (wrong spacing and form) | 37–114° knee | 6 counted (1 flagged leaning), 1 attempt | **Q**: no spacing or back-knee rule; one feet-together rep is a possible attempt-recognition fault |
| Calf raises, correct (own-ex-2) | 6 | 5.5–6.4 cm | 5 counted | engine start: the 1st raise was held during the start |
| Calf raises, wrong (own-ex-3) | 0 (bent-knee heel raises; frames show the heels leaving the floor every time, section 8) | 1.3–9 cm | 2 counted with "knee bent", 3 attempts, 1 small movement | **Q**: knee bend flags but does not stop a count. The suspected **M** is withdrawn: the 9 cm is a real high, bent-knee heel lift. |
| Phone, 26 Dec, lunges | 20 | 127–158 % | 20 counted | OK |
| Phone, 26 Dec, calf raises | 15 | 102–153 % | 15 counted | OK |
| Phone, 27 Dec, "halfway then full" lunges | 11 (about 5 halfway) | 111–157 %, no step between halfway and full | 11 counted | **unresolved M or T** (below) |
| Phone, 27 Dec, "halfway then full" calf raises | 6 (about 4 halfway) | 118–141 %, then 164 % (too quick) | 5 counted, 1 not held | **unresolved M or T** |

**The open question from 27 Dec.**
- In order, the owner's halfway movements measured no smaller than their full ones: calf raises 141, 125, 135, 118,
  120 % against full raises on 26 Dec at a median of 133 %.
- Either the camera does not see the difference, or the halfway movements were close to full. Only a reference can
  tell.
- The calf metric is an **ankle-rise proxy in estimated centimetres**: the heel point is often hidden, and centimetres
  come from body proportions. It has never been checked against a ruler.
- This is the most important measurement question found. It needs one physical test (section 6).

## 4. Physiotherapist validation matrix

Nothing here is decided by engineering.

| Exercise | Rule now (draft) | Evidence | Questions for the physio |
|---|---|---|---|
| All 25 | counts at 85 % of target; attempt at 50 %; start of movement at 35 % | engine defaults | 1. Is 85 % the right tolerance, or should each exercise have its own? 2. Should a movement below 50 % be shown to the patient at all? |
| Shoulder flexion | target 150°, counts from 132° | owner's correct raises 110–120° | What full flexion should count for a typical patient, and per range level? |
| Shoulder abduction | target 150°, counts from 132° | owner's raises 95–122°, elbows bent | Target? Is a bent elbow a fault that stops a count? |
| Neck side bend | target 35°, counts from 29.8° | measured 21–28° (video about 30–40°) | Target, once the angle is checked (section 6)? |
| Neck rotation | target 50°, counts from 42.5° | owner 39–63° | Target? Should glances while sitting be excluded? |
| Forward lunge | knee to 100°, counts from 109.8° knee angle; checks: knee past toes, leaning forward | full lunges 127–158 % of target; halfway not separated | Depth target? Limits for foot spacing (measured 1.03–1.11 torso lengths) and back-knee height (−0.03 to 0.13 torso lengths above the floor line)? Do these stop a count or only coach? |
| Calf raise | ankle rise 3.5 cm, counts from 3.0 cm, hold 0.4 s; check: knee bent | full raises 102–153 %; halfway 118–141 % | Required heel height (cm)? Hold time? Does a bent knee stop a count? |
| Squat | knee to 100°, counts from 110°; checks: knee valgus, side lean | earlier library clips | Depth target? Add heel lift and forward lean? |
| Chin tuck, shrug | 3 cm, hold 1.5 s and 0.7 s | chin tuck untested: recordings were framed head to chest | Targets in cm, hold times |
| Holds (plank 160°, balance 4 cm foot lift) | 30 s | – | Body-line limit; foot-lift height |
| Every form check | fixed engineering limits inside each check | none clinical | Which checks stop a count, which only coach? Which are "compensation"? |
| 11 inactive exercises | draft | synthetic only | Approve the rules before any recording-based check |

## 5. Patient feedback (UNIT)

**New tests:** `artifacts/web/src/lib/feedback-coverage.test.ts` and `seen-line.test.ts`.

| Reason | English and Hindi checked | Result |
|---|---|---|
| Range not reached | tip, engine cue, "seen" line | pass |
| Hold not met | tip, engine cue, "seen" line | **bug found and fixed** (below) |
| Incorrect form | every form check of every active exercise: message plus spoken cue | pass (all have Hindi) |
| Poor visibility | 7 framing cases plus 2 view hints; each different | pass |
| Low tracking confidence | "N not confirmed by the camera" | pass |
| Movement too small or too quick | none | **gap:** silent by design; wording is an owner decision |

**The bug:**
- The screen compared the movement's hold message with the one from the *original* engine. Patients use the newer
  engine, so the check never matched.
- A raise that reached the range but was not held therefore showed "Not the full range: go a little further", while
  the voice said "hold the top a little longer".
- It is now "Full range reached: hold the top a little longer." It was found on the owner's 27 Dec calf raise.

## 6. What needs the owner or the physio

1. **Physical test, about 5 minutes:** calf raises and lunges, 3 small, 3 halfway, 3 full, while a second phone films
   from the side (or the screen is recorded) and the session's diagnostics are saved. This separates camera error from
   movement for the open question in section 3.
2. **Angle reference:** mark the 40 frames in `bench/camera/angle-reference/annotate.html`, prepared 26 Dec. This
   checks the angle itself (neck side bend reads low).
3. **Physio:** the questions in section 4.

## 7. Small, halfway and full test, 27 Dec morning (PHYSICAL, real app, one-person mode)

**What was done:**
- the owner was asked for 3 small, 3 halfway and 3 full lunges;
- received: the lunge diagnostics file only. The calf-raise file and the side video were not received yet;
- file in `data/diag-2026-12-27b/`, outside git.

**What the app decided:** 9 lunges, all counted, at 131–149 % of the draft target. No partial attempts and no small
movements.

**Three measures per lunge.** The app's metric was checked against two other readings of the same landmarks:

| Lunge | App depth | Knee angle in the picture | Hip drop (share of leg length) |
|---|---|---|---|
| 1, 2 | 135 %, 139 % | 77°, 78° | 49 %, 43 % |
| 3 to 9 | 131–149 % | 65–79° | 51–58 % |
| 26 Dec full lunges (8 shown) | 145–158 % | 57–72° | 52–59 % |

**What it shows:**
- The three measures agree. The first two lunges were slightly shallower; all nine were deep.
- None looks like a small dip, which would be a hip drop of roughly 10–20 % of leg length.
- **On this file the app does not fail to see a difference. The movements were all close to full depth.** A natural
  forward step bends the front knee a lot even when the lunge is meant to be small.
- **Limit:** all three measures come from the same pose model, so a model error would affect them all. The side video,
  once received, settles it.
- The calf-raise question (ankle-rise proxy in estimated cm) stays open until its file and video arrive.

**Owner (27 Dec):** no side video or calf-raise file was recorded. The lunge result stands as measured, with no independent reference. The calf-raise question stays open; the simplest reference next time is a screen recording on the Kynex phone, which shows the heels as the app sees them.

## 8. Calf-raise measurement: own-ex-3 and the two sets of percentages (RECORDED VIDEO, SOURCE)

### own-ex-3, checked frame by frame, independently of the pose points

**How it was checked:**
- the original video (576x1024, 30 fps), cropped to the feet;
- 4 frames per second for the whole clip, plus each movement's peak frame beside a standing frame;
- the picture timing matches the engine timing.

| Engine movement | Engine reading | What the frames show |
|---|---|---|
| 5.4–5.9 s, small movement | 1.3 cm (37 %) | a slight heel lift |
| 8.8–10.9 s, counted, knee bent | 3.9 cm | a clear raise onto the toes, knees slightly bent |
| 12.3–12.9 s, partial | 2.2 cm | a small-to-moderate raise |
| 14.3–15.2 s, partial | 2.6 cm | a small-to-moderate raise |
| 17.0–17.9 s, partial (not held) | 4.5 cm | a clear raise |
| 19.4–23.5 s, counted, knee bent | 9.0 cm | a very high heel lift with the knees well bent (knee angle 137°), the foot nearly vertical at 22.3 s |

**Resolution:**
- The heels leave the floor in every movement the engine recorded, and the engine's ordering matches the pictures.
- The 23 Dec label "small knee bends with heels down" was a coarse frame-strip reading by Claude, not the owner's words.
  It is **withdrawn** (`labels.tsv` corrected). The 23 Dec report ("heels leaving the floor") was right.
- The owner's "wrong" version is **bent-knee heel raises**. Whether a bent-knee raise may count is a physio question.
  It is counted now, with "knee bent" flagged.

### Can something other than the heels make an ankle-rise reading? (`bench/camera/audit/calf-scale.ts`)

**How the reading is built:** ankle rise in cm = the ankle point's rise in the picture × a scale. The scale is the
model's torso length in metres divided by the torso length in the picture.

| Possible cause | Checked how | Result |
|---|---|---|
| Knee bending | a knee bend with the heels down *lowers* the knee; the engine requires the knee to rise at least half as much as the ankle, or the movement is not confirmed | in every own-ex-3 movement the knee rose with the ankle (0.9–8.8 cm). The one knee-bend-like movement on 27 Dec ("knee rising too small", 1260 %) was refused as not confirmed. **No false count from knee bending.** |
| Scaling (trunk lean shortens the picture torso) | rise at the scale of the moment vs at the standing scale | at most +0.4 cm (the 9 cm movement: 8.9 vs 8.5 cm; others 0.0–0.1 cm) |
| Standing reference drift | recomputed from the lowest steady ankle level | engine and recompute agree within 0.6 cm (own-ex-2: 5.5–6.4 vs 6.0–7.0 cm) |
| Perspective and body proportions | not testable without a ruler | **open.** The centimetres depend on the model's torso length; the same raise can read differently at another distance or camera. |
| Landmark displacement (ankle point jumping) | heel and ankle points move together (heel 0.4–1.6 cm more, as the foot pivots) | no jumps at the peaks |

**Separation in the recordings:**
- The owner's correct full raises (own-ex-2) read 5.5–6.4 cm (6.0–7.0 at the standing scale).
- The bent-knee and smaller raises (own-ex-3) read 1.3–4.5 cm, plus the one very high lift.
- On these recordings small and full raises separate.
- On the phone (front camera, closer) full raises read lower: about 3.6–5.4 cm. That is why the test below matters.

### 108–133 % against 118–141 %

**Same five calf raises (27 Dec), two sources:**
- 118–141 % is the phone's own value (`rep-analysis`).
- 108–133 % came from `replay-diag.ts`.

**Why they differed:**
- Patients run with peak refinement on, which reads the *unsmoothed* points (`EXPERIMENTAL_SWITCHES.repPeakRefinement`).
- The replay built its smoother without keeping them, so it used the smoothed peak: the same reps, read 6–8 % lower.
- **Fixed:** the replay keeps the unsmoothed points. Peaks now match the phone within 0.3 %.
- Counts are unchanged on all 5 phone runs (20, 15, 11, 5 and 9).
- The 26 Dec report's calf-raise figures are corrected.
- The "not held" raise reached 164 % and was held for 399 ms against 400 ms: 1 ms short.

### For the owner's next test (3 small, 3 halfway, 3 full raises, 3 knee bends with the heels down)

**Tools:**
- `RUN=<n> MOVES=moves.tsv node bench/camera/replay-diag.ts <diag> calf-raise` lists every movement: outcome, reading
  (cm and % of target), time held against time needed, form faults, and tracking confidence (share of frames seen,
  longest gap, level).
- `node bench/camera/audit/movement-strips.ts moves.tsv <screen recording> <offset> <dir> [crop]` cuts a picture strip
  for each movement, for grading the visible heel lift by eye.
- Tried on own-ex-3.

**What will be reported:**
- **Separation:** readings of small, halfway and full raises.
- **False positives:** knee bends counted, attempted or shown as movements.
- **False negatives:** raises missed.
- **Hold** and **confidence** for every movement.
