# Neck exercises from a head-and-shoulders view: frozen criteria (23 Dec 2026, before any result)

Owner request (23 Dec): investigate letting the neck exercises work when the camera shows only the head and shoulders.
Today, 11 of the 16 neck recordings never start counting: they are cropped at the chest, and four gates need the hips.
1. Subject lock-on anchors on a shoulder and the hip below it (`subject-continuity.ts` describe()).
2. Placement box "upper" = nose, shoulders, hips (`tracker.ts` UPPER_POINTS).
3. In-frame counting points for "upper" = shoulders and hips (`framing.ts` countingPoints).
4. "Upright" start position = the shoulder-to-hip line within 50 degrees of vertical (`tracker.ts` inStartPosition).

## Change under test (one attempt, opt-in, offline only)
- A tracker framing **"head"** (box and counting points: nose and both shoulders; upright = the nose above the shoulders,
  with the shoulder-to-nose line within 50 degrees of vertical).
- A SubjectContinuity option **anchor "head-shoulders"**: the person is anchored on the shoulders and nose instead of
  shoulder and hip. Centre = shoulder midpoint. Size = the larger of the shoulder width and twice the nose-to-shoulder
  distance. Every other rule (one person to lock on, continuity gates, ambiguity, body-size profile) is unchanged.
- Used only for exercises whose required points are all head or shoulder points (neck rotation, neck side bend, chin
  tuck), and only when the caller asks. Nothing changes in the app; `framingFor` and the defaults are untouched.

## Reference
Claude labels all 16 neck clips from frame strips **before** any engine output with the change is seen. One rep = one
turn (rotation) or tilt (side bend) to one side and back, which is how the tracker counts alternating exercises. These
are development labels (RECORDED VIDEO tier), not human annotation.

## Pass (all needed to recommend a phone test)
1. Placement completes on at least 9 of the 11 chest-up clips.
2. On the 16 neck clips, against the labels: at least half exact, total |error| at most 25 % of labelled reps, and no
   clip over-counted by more than 1.
3. The 5 neck clips that already work: total |error| no worse than today's.
4. Every non-neck clip: identical counts and placement (the change must not reach them).
5. All existing tests pass; new unit tests show that with the head anchor two people at acquisition are still refused,
   and a stranger's head and shoulders do not take over a locked patient.
