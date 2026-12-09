# P5.2 stable camera-view recognition, 10 Dec 2026

Criteria (set before the change): on the real squat clip (filmed near the front/diagonal boundary, 5 fps) cut
committed view changes by >= 50%; keep synthetic classification away from boundaries; still detect a genuine change
within 1 s at 30 fps and 1.5 s at 5 fps.

Change (`ViewTracker({ stable: true })`; the Movement Lab uses it): an 8 deg dead band around 30 / 60 deg biased toward
the committed view, and a change must persist 500 ms AND >= 3 frames.

| Real squat clip | P4 changes / min | P5 changes / min |
|---|---|---|
| MediaPipe Full | 14 | **0** |
| MediaPipe Lite | 23 | 14 (-39%) |
| Both streams | 37 | 14 (-62%) |

Met for the clip overall and for Full; NOT for Lite alone. The front-facing clip is unchanged (0 changes). Synthetic:
flicker 22-38 deg never changes the view; a 0 -> 85 deg turn is detected within 1 s (30 fps) / 1.5 s (5 fps); classes
away from the boundaries unchanged (3 new tests). Limitation: on the ambiguous clip Full commits to "front" with mean
confidence 0.01: the confidence correctly signals ambiguity; there is no view annotation to say which class is right.
