# Solving the depth problem. Limits, written before any result (2 Jan 2027)

**People:** COMFI (Zenodo 18163808, CC BY 4.0). 9 development people only. The 9 verification people's videos stay unopened until one candidate is frozen; then one run. Every learned method is scored on development people it was not trained on (leave one person out).
**Model error** = our formula on camera points minus our formula on laboratory joint centres, same moment. Angles: elbow bend, arm raise, knee bend, hip bend (counter's formula). "Top" = the pictures in the highest tenth of the true angle.
Already known before writing this: MediaPipe's own figures on these people (`../2027-01-02-angle-benchmark/RESULT.md`). Nothing else.

## A. Another pose model, or a learned depth correction behind MediaPipe
| | Limit |
|---|---|
| P1 | Mean absolute error, averaged over the four angles, at least 30 % lower than MediaPipe |
| P2 | No angle more than 2 degrees worse, from any camera |
| P3 | Error at the top of elbow and knee at least halved |
| P4 | Bone lengths steadier than MediaPipe's (spread of forearm and shin length within a recording) |
| P5 | Phone: download at most 30 MB and at most twice MediaPipe's time in the browser on the same computer. A phone test is still needed afterwards |
| P6 | Licence of code **and weights** allows commercial use; training data without a non-commercial limit, or a lawyer's yes |

A model that passes P1 to P4 but not P5 or P6 is reported as "shows what is possible", not adopted. MediaPipe is not replaced without P1 to P6, the verification run and the owner's yes.

## B. Elbow, one approved attempt: movement quality only
The corrected angle judges how far a curl went. **It never detects, counts or refuses a repetition.** Not the failed `elbowDepth`.

| | Limit on the 9 verification people |
|---|---|
| Q1 | Elbow bent past 90: mean absolute model error at least 40 % lower |
| Q2 | All elbow positions: root mean square at least 20 % lower, 95 % point not higher |
| Q3 | No camera position more than 2 degrees worse |
| Q4 | Repetitions counted: identical with and without, in every recording we hold |
| Q5 | "Full" or "not full" (true bend 110 or more, as today's limit) agrees with the laboratory in at least 90 % of elbow bends, and more often than today |

## C. Camera position
Four cameras film the same moment, so the same movement is compared with itself. Position = how far the person is turned from the camera: front 0-30, half front 30-60, side 60-120, half back 120-150, back 150-180. Tasks with side views: Lifting, Side overhead, Circular walking; front and back: the exercises.
A different position is recommended for an exercise only if its error is at least 3 degrees **and** 20 % lower than the exercise's present position, in at least two thirds of the people. Otherwise: no change. Exercises without matching movement in the data: said so, no recommendation.

## D. Impossible measurements
A check that marks a picture as not trustworthy (bone length, joint limits, impossible speed) is kept only if marked pictures have at least twice the error of the others, it marks at most 15 % of pictures, and it works on people it was not set on.
