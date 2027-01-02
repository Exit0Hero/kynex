# Simplification-first plan (owner directive, 31 Dec 2026)

## Frozen
Sprint 2 and Sprint 3/3C experiments, and skeleton concepts A to D. No code is added to them. They stay on GitHub:
`feat/sprint-2-movement-intelligence` (merged), `feat/sprint-3-measurement`, `feat/sprint-3c-corrective`, `feat/mobility-baseline`. Nothing is deleted.
A change enters the camera only if it answers the five questions with real recordings and then a phone test.

## Minimal architecture
`Camera -> MediaPipe, one person -> person check -> one measurement filter -> counter`; on the side, `drawing filter -> skeleton`.
When a repetition closes, its depth is corrected once.

This is close to what already runs. The weight is around it: of about 14,000 engine lines, some 6,500 belong to frozen work (whole folders
`secondary`, `extended`, `models`, `measurement`, `assessment`, plus three guard files). **All of it is still reachable from the patient app's source**, because everything
sits behind one entry file (the build may drop part of it; not measured). Being switched off is therefore not the same as being absent.

## Removal order, each its own small change, only after its results are confirmed saved
| Step | What | Dependency found |
|---|---|---|
| 1 | Move frozen folders behind a separate test-only entry | `ExerciseRun.tsx` (orchestration), `pose.ts` (secondary, guards), `MeasurementDetail.tsx` (assessment), the lab pages |
| 2 | Take out switches that failed twice | `camera-switches.ts`, `pose.ts`, `tracker.ts` options |
| 3 | Bad-frame check | none on counts; check two-person and occlusion tests |
| Keep | `measurement/view-limits.ts`, `quadratic.ts` | used by the live counter |

Pass rule for every step: identical results on all recordings and the regression suites. Not started: it needs the head-to-head first, since the losing camera should not be tidied.

## Other SDKs (vendor pages, read 31 Dec 2026)
| | [QuickPose](https://quickpose.ai/sdk-pricing/) | [Kemtai](https://kemtai.com/digital-health-platforms/) | [Sency](https://www.sency.ai/pricing) |
|---|---|---|---|
| Fits our web app? | no web version stated; iOS, Android, [React Native](https://github.com/quickpose/quickpose-react-native-pose-estimation) | "any device with a camera"; browser not stated | not stated |
| Video stays on device | yes, claimed | yes, claimed | model runs on device, claimed |
| Price | free to 10 devices a month; $25 for 100, $50 for 1,000 | not published | $99.99 for up to 100 users, $499 to 500 |
| Licence | Apache 2.0 per its [terms](https://quickpose.ai/terms-and-conditions/) | contract | contract |
| Accuracy evidence | none published; its terms disclaim accuracy | "scientifically validated", no numbers on the pages read | none found |
| Runs on | **MediaPipe, the model we already use** | own | own |
| Verdict | **benchmark only**: free, reads video files on iOS. It cannot see better than MediaPipe; it may count or start better | ask for a trial if we lose the head-to-head; the only one claiming a US FDA listing (unverified) | lowest priority: fitness focus |

Legal must read any licence before use. Creating accounts is the owner's step. No SDK was installed.

## Order of work
1. Owner decides on the narrower foot rule; then one phone session (squat, lunge, calf raise, with feet low in the picture).
2. Two people count the 36 clips.
3. Colleague's build: same-video comparison.
4. Record the independent set; run both frozen builds once.
5. Winner gets the removal steps above.
6. Calf raise's fragile standing reference is the next defect to examine. No fix is proposed yet.
