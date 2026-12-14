# Retest root-cause audit (13 Dec 2026). Build 805da15, experimental engine, iQOO Neo 9. Analysis only.

Inputs: 9 recordings (D:/dev/kynex-fixtures/phone-2026-12-12-retest), owner's experience ratings (no independent counts),
67-video internet set. Script: D:/dev/tmp/retest-audit.mts (output retest-audit.json). The prescribed rep count is
not used as truth anywhere.

## Per-exercise evidence (seconds per person-tracking state; "rejected" = model found exactly one person, our layer refused it)
| Exercise | Owner | accepted / rejected 1 person / withheld 2+ / model found none | weakest landmarks (visibility p50) | jitter p90 (% torso) | orig vs exp full/partial |
|---|---|---|---|---|---|
| Squat | good | 54 / 4 / 2 / 2 | feet .89 | <= 7.9 | 11/0 vs 10/0 |
| Calf raise | very poor | **15 / 69 / 5 / 6** | ankles .65, feet .49 | ankles 14, feet 16 | 0/0 vs 0/0 |
| Forward lunge | issues | 84 / 12 / 1 / 14 | ok | feet 10 | 17/0 vs 16/0/1 unverified |
| Glute bridge | issues | 92 / 4 / 7 / 3 | wrists .81 | <= 6 | 7/3 vs 5/3 |
| Elbow flexion | good | 86 / 1 / 0 / 0 | ok | wrists 4.9 | 18/10 vs 24/4 |
| Neck side bend | issues | 254 / 6 / 0 / 2 | feet .61 | ankles 8 | 11/28 vs 13/26 |
| Chin tuck | issues | 70 / 11 / 0 / 0 | wrists .77 | hips 5 | 10/1 vs 10/1 |
| Neck rotation | issues | 67 / 2 / 0 / 0 | feet .57 | ankles 15, feet 17 | 16/3 vs 16/3 |
| Shoulder flexion | issues | 126 / 9 / 0 / 2 | knees .81 | wrists 18, elbows 10 | 19/1 vs 24/0 |

Shared: pose inference 52-58 ms p50 on the main thread (one long task per frame), 10.7-13.8 poses/s, capture-to-draw
80-90 ms p50; world bone-length variation 3-13 % (upper arm/forearm up to 12.6 %); per-frame depth step p90 2.3-4.4 cm.
Face shadow (neck): face found 79 % (side bend), 61 % (rotation), 14 % (chin tuck, side-on) of samples vs full-body
accepted 97-100 %; shoulders 87-97 %; face yaw step p90 31 deg during rotation; 26-47 ms per face inference.

## Confirmed root causes
**RC1 Critical. Person tracking never re-acquires a lone person who moved (our experimental layer).**
artifacts/web/src/lib/subject-continuity.ts: after the first lock, a single candidate is accepted only if within 0.95
torso lengths and 0.45-2.2x size of the last ACCEPTED position; rejected frames do not move that anchor and the gate is
deliberately never widened after loss. A person who moves further (e.g. steps back as the app instructs) stays rejected
while alone. Calf raise: 69 of 95 s rejected after two "step back" prompts; also lunge 12 s, chin tuck 11 s, shoulder
flexion 9 s. Experimental-only (pose.ts:197), so the original engine's live path would not withhold these frames.
Not yet proven per frame: rejected candidates are not recorded, only state transitions.
Infrastructure: the existing acquisition rule ("lock needs exactly one person") and the existing 3-frame recovery.
Proposed fix: after an interruption, if exactly one person is present for N consecutive frames, re-acquire (new anchor)
as at session start; keep withholding when 2+ people are present. Log the decision reason (lastDecision) and the
rejected candidate's position for every withheld frame.
Acceptance: synthetic tests (person steps back 2 torso lengths alone -> re-acquired within N frames; second person
present -> still withheld; walk-past cases unchanged); existing subject-selection tests pass; physical: calf raise and
"step back" prompts no longer cause loss > 2 s.

**RC2 High. Main-thread pose inference (shared, both engines).** ~55 ms per frame blocks the page; 11-14 poses/s.
Infrastructure: worker inference exists but is off until W4-W6 pass. Fix: re-run W4-W6 on the current build.
Acceptance: the frozen W4-W6 criteria.

**RC3 High. Feet/ankles weak in side-on and full-height framing (pose model).** Calf ankles .65 / feet .49 visibility,
jitter p90 14-16 % of torso; neck rotation feet .57. Model limit near the bottom edge and in profile. Infrastructure:
start-only foot room 0.90 (in this build). Fix: framing guidance only (no engine change); recheck after RC1.

## Suspected root causes (need more evidence)
- RC4 Medium. "Withheld, 2+ people" (glute bridge 7 s, calf 5 s): two-person detection (experimental) may see a
  ghost/second pose. Needs: was anyone else or a mirror/poster in view? Log candidate count and positions.
- RC5 Medium. 3D estimate instability (bone length CV up to 12.6 %, depth steps 2-4 cm) affecting 3D-angle exercises
  (elbow, shoulder). Existing joint-jump and limb-swap guards are switched off; evaluate them offline on these runs.
- RC6 Medium. Neck side bend: 26-29 partials in BOTH engines -> shared range/target issue, not tracking (body accepted
  254/262 s). Needs an independent count and angle reference.
- RC7 Low-Medium. Coaching: "Your phone has moved" during the lunge, 11 "keep your elbow by your side" cues, "Please
  turn side-on" at the end of glute bridge and chin tuck. Needs video to confirm whether they were wrong.

## Neck: face tracker (shadow) assessment
The face tracker does not add availability over the full-body model in these runs (body 97-100 % vs face 14-79 %) and
is unstable in profile and during rotation (yaw step p90 31 deg). It does not explain or solve the neck issues seen.
Keep face-assisted counting off. Baseline 19 %/32 % neck availability was not reproduced (framing improved).

## Engines on identical input
Detection and person-tracking problems are shared input to both engines. The engines differ mainly on elbow flexion
(18/10 vs 24/4), shoulder flexion (19/1 vs 24/0), glute bridge (7/3 vs 5/3) — counting differences, not tracking. RC1
and RC4 belong to the experimental layer (subject continuity, two-person detection), not the shared pose model.
Internet set (no person tracking offline): 27/67 videos have poor detection (pose-model/video quality); no RC1 pattern
can occur there.

## Proposed order (shared first)
1. RC1 re-acquisition + withheld-frame logging (all exercises; criteria frozen first).
2. RC2 worker inference W4-W6 re-evaluation.
3. RC5 offline evaluation of the existing guards; RC4 logging.
4. Then calf counting, neck range (RC6), coaching (RC7) with independent counts.
