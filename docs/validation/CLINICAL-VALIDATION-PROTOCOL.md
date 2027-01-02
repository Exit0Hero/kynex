# Clinical validation protocol (draft for the physiotherapist)

31 Dec 2026. **Not started and not approved.** Led by a registered physiotherapist, who decides every item marked (P). Engineering does not set
clinical limits. Whether an ethics committee must approve it first is to be settled **before** anyone is recruited (P).

## Two different questions
| | Engineering validation | Clinical validation |
|---|---|---|
| Asks | Does the software do what we built it to do? | Is the number true, and repeatable, on real people? |
| Measured against | simulated movement, recordings, a phone on a tripod | a goniometer or inclinometer read by a physiotherapist |
| Led by | the owner | the physiotherapist |
| Done so far | Sprints 1-3C, mostly simulated | **nothing** |
| Lets us say | "engineering estimate" | only what this study shows, in the group it was shown in |

Passing the first never stands in for the second.

## Questions
1. **Agreement:** how close is Kynex's angle to the reference at the same moment? 2. **Repeatability:** how much does it differ on the same person on
another day, with no real change? 3. **When not to trust it:** view, light, clothing, body shape, side.

## Equipment
- A calibrated digital inclinometer (first choice) or a 30 cm long-arm goniometer. Write down make, serial number and calibration date.
- A test phone with the fixed app version, tripod, floor tape, skin-safe markers, light meter, plumb line, chair, clock.
- Before every session: check the inclinometer at 0 and 90 degrees against a wall. More than 1 degree out: don't use it.

## People
- **Pilot:** 10 healthy adults. Only to test the procedure and work out the final number with a statistician.
- **Main study (to be confirmed by the statistician):** about 40 without and 40 with a musculoskeletal complaint, 18-75. Balanced for sex, spread over age, height, weight, skin tone and clothing. Report who was left out and why.
- **Not included:** recent surgery or fracture, instructed not to bear weight or move the joint, dizziness or falls, unstable heart or lung disease, a neurological loss that makes standing unsafe, pain at rest over 5 of 10, pregnancy unless the physiotherapist agrees, no capacity to consent (P).

## Consent
Written, in the person's language, before any recording. It says: what is measured, that it is research and not treatment, what is kept (angles and body points; **video only with
a separate yes**), where, who sees it, when it is deleted, and that stopping at any time costs nothing. Codes only (K001) in every file; the list of names stays with the physiotherapist, locked and apart.

## Camera set-up
Upright, lens at hip height, 2.5 m from the person, tape for the feet, at least 300 lux on the person, one person in view, fitted clothing, joints visible. Front and side views as in the table.
Then a smaller part (10 people): 2.0 and 3.0 m; lens at knee and chest height; turned 20 degrees; 100 lux; loose clothing.

## Procedure
1. Consent, screening, pain score. 2. Mark the bony points. 3. One practice. 4. **Stand still for 10 seconds** (the app learns this person's stillness). 5. The movements, in random order.
6. At each position: hold 3 seconds, say "now", read the reference; the assistant presses the marker. **Kynex's number is covered**; the assessor finds it out only after the reading is written.
7. Three trials a position, back to the start between trials. 8. Pain score again.

| Movement | View | Reference: fixed arm / centre / moving arm | Positions held |
|---|---|---|---|
| Squat, knee bend | front, then side | outer thigh to hip point / outer knee / outer ankle | stand, about 30, 60, own comfortable depth |
| Arm raise to the side | front | down the trunk / front of shoulder / upper arm to outer elbow | down, about 45, 90, own highest |
| Arm raise forward | side | side of trunk / outer shoulder / outer elbow | down, about 45, 90, own highest |
| March, hip bend | side, then front | side of trunk / hip point / outer knee | stand, about 45, own highest |
| Calf raise, heel height | side | ruler from floor to heel | flat, half, own highest |

Neck movements have their own protocol (`docs/cervical/`, PR 67). Then 10 free repetitions at the person's own pace: this checks counting, side and movements missed or invented. A handheld reference can't follow a moving joint,
so **the angle at the moving peak stays unproven** unless a motion laboratory is used (P).

**Repeatability:** the same person after 2 to 7 days, same time, clothes and set-up. No treatment change in between, and pain within 1 point; otherwise analysed separately. A second assessor re-measures one third of people, without seeing the first readings.

## What is worked out (per movement, side and view)
- **Agreement:** mean difference, mean absolute difference, 95th percentile, Bland-Altman limits with confidence intervals. More trials from one person are not treated as more people.
- **Repeatability:** ICC(2,1), standard error of measurement, smallest detectable change; the same for the assessors, as a yardstick.
- **Use:** share of trials with no number, reasons, wrong side, missed and false movements.
- **Per group:** age, sex, body shape, skin tone, clothing, pain or none, phone. Missing numbers are counted, never dropped.

**Proposed limits, to be agreed before the first person (P):** mean absolute difference at most 5 degrees, 95 % limits within 10 either way, ICC at least 0.85, a number in at least 90 % of good-condition trials, 0 wrong sides.
Plan, version of the app and limits are fixed and dated first. No setting changes during the study; a changed version starts again.

## Safety
The person moves on their own and is never pushed. A chair or rail within reach; assistant beside anyone unsteady. Rest whenever asked.
**Stop the movement:** pain up by 2 or more, or over 5 of 10; sharp or spreading pain; numbness; loss of balance.
**Stop the visit:** chest pain, breathlessness, dizziness, faintness, changed sight or speech, sudden weakness. Get medical help first, paperwork second.
**Stop the study:** any serious event, a privacy breach, or 2 similar injuries, until the physiotherapist (and committee) agree to go on. Every event goes in the log.

## Templates
`templates/clinical-readings.csv`, `clinical-visits.csv`, `clinical-events.csv`: empty forms. **Filled-in ones never go on GitHub.**

## After
The physiotherapist signs what may be shown to whom and in what words. A movement that fails stays "engineering estimate", or off. Then the owner decides separately about patients.
