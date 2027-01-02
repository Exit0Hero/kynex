# Different ways to recognise and count movements (2 Jan 2027)

Desk research only. Nothing was built, downloaded as data or models, or tuned. The camera engine stays frozen; patient use stays NO-GO.
**How to read it:** **[S]** the source says it. **[I]** my inference. **[?]** could not verify. "Within one" means the count was at most 1 wrong. That is
generous: on a 3-repetition clip, 2 and 4 both pass. We score exact counts, so published figures look better than ours would.

## Short answer
1. **Nothing published is ready to replace our counter.** I found no method shown to count live, in a phone browser, on real patients, with false counts reported.
2. **The best-supported different idea is matching against an example**: compare the moving body with one recorded repetition and ask "is this the prescribed exercise?"
   It targets our biggest loss, the start and view rules ([our audit](../../bench/results/2027-01-02-detection-vs-validity/RESULT.md)).
3. **Judging "done well" is much harder than counting.** Good published systems are only slightly better than chance on new people.
4. **Big video counters do not fit**: made for whole recorded videos, heavy, and the ones checked are trained on web video with unclear commercial rights.

## What a new method must fix
From our audit (82 movements in 22 downloaded clips; 35 in the owner's 5 correct recordings; development labels):

| Our failure | Size | Can a new recogniser help? |
|---|---|---|
| Start refused although the feet were seen | 8 missed | Yes. It gives other evidence that the exercise began |
| Camera angle refused | 9 missed | 3 perhaps. The other 6 are seen from behind and the body points do not show them |
| Body outside the picture | 4 missed | No |
| First movement made during the start check | 2 missed | Yes, by counting it a moment later |
| Start check repeated in mid-set | 3 missed | Perhaps |
| Recording ends during the last movement | 2 missed | No |
| Seen but "not far enough" | 18 rejected | It can report "movement seen". Whether it is valid is a physiotherapist's decision |

**A warning from our own data:** a simple whole-clip check of the raw points got 19 of 22 movement clips right, but only 3 of 14 clips with nothing to count.
Finding movement is easy. **Not counting other movement is the hard part**, and most papers below do not report it.

## The seven families

### 1. Count any repeating action from video (no exercise definition)
| Method | Result on RepCount (web exercise videos), within one | Conditions |
|---|---|---|
| RepNet (2020) | 53 % in its [authors' 2024 re-test](https://arxiv.org/html/2411.08878v1); 1 % in a rival's retrained version | whole video, tried at several speeds |
| [TransRAC](https://arxiv.org/abs/2204.01018) (2022) | 29 % | whole video |
| [PoseRAC](https://arxiv.org/abs/2303.08450) (2023) | 56 % | body points from BlazePose, our model's family; whole video given at once |
| [ESCounts](https://arxiv.org/html/2403.18074v2) (2024) | 56 %; 60 % with 3 examples from the same video | 64-frame windows over the full video; large frozen video network |
| [DiffRAC](https://arxiv.org/abs/2611.41907) (30 Nov 2026) | 74 % | runs a 5-billion-parameter video model |

| Question | Answer |
|---|---|
| Different how? | Looks for repetition itself, not a joint angle [S] |
| Helps with | Refused start, odd camera angles [I] |
| Does not help with | 1 to 3 repetitions: too little repeats [I]. Right exercise or good form [I] |
| Warning | In a small physiotherapy test RepNet [found no repetitions at all](https://repository.essex.ac.uk/42394/1/s41598-025-29062-7.pdf) in several squat and leg-raise clips [S]. Only six healthy people from the research team, under 100 repetitions |
| Live, in a browser? | Not as published. PoseRAC scores each picture separately, so it could run live [I]; the others need long windows |
| False counts | High risk: any repeated action counts. Not reported in the papers I read |
| Code licence | RepNet [Apache 2.0](https://github.com/google-research/google-research), TransRAC [Apache 2.0](https://github.com/SvipRepetitionCounting/TransRAC), PoseRAC [MIT](https://github.com/MiracleDance/PoseRAC), ESCounts [MIT](https://github.com/sinhasaptarshi/EveryShotCounts) |
| Weights licence | No separate statement found [?] |
| Training data | RepCount part A is [1,041 YouTube videos](https://svip-lab.github.io/dataset/RepCount_dataset.html); no commercial permission found [?] |
| Cheap test | None proposed. Rejected as a main route |

A newer "live counting" paper ([StaMina, 2026](https://arxiv.org/abs/2609.35416)) uses 4 and 8-billion-parameter models at 1 picture a second. Not for us.

### 2. Match the whole body against an example repetition
| Source | What it shows |
|---|---|
| [Sarsfield 2019](https://pubmed.ncbi.nlm.nih.gov/30990184/) | **One** example repetition; flexible time matching (DTW). Tested on healthy people **and stroke patients**, depth camera. Abstract claims real time, and that **small range of motion does not stop it** while other exercises are still told apart [S]. About 90 % of stroke repetitions correct according to a [search extract of the thesis](https://irep.ntu.ac.uk/id/eprint/38247); I could not open it [?] |
| [Lin and Kulic 2014](https://pubmed.ncbi.nlm.nih.gov/23661321/) | Live splitting with statistical templates: **87 % with the person's own template, 79-83 % with other people's**. 20 healthy people, 4 patients; body sensors or motion capture [S] |
| [PersonalPT 2024](https://personal-pt.github.io) | One physiotherapist demonstration video with its repetitions marked by hand, MediaPipe points, "active or resting" per picture: 81 % within one on its home-like set, 72 % on a laboratory set [S]. Volunteers, not shown to be patients |
| [SPRING 2007](https://kilthub.cmu.edu/articles/journal_contribution/Stream_Monitoring_under_the_TimeWarping_Distance/6609938) | The same matching with a small fixed cost per new reading, and no window to choose [S] |
| **Against:** [PersonalRAC thesis](https://attena.ufpe.br/bitstream/123456789/63945/1/DISSERTA%c3%87%c3%83O%20Paulo%20de%20Oliveira%20Guedes.pdf) | Tried windowed DTW for live counting and **called it ineffective**: speed and range vary too much and neighbours merged. Its replacement got 64-71 % within one [S] |
| Google's [key-pose recipe](https://chuoling.github.io/mediapipe/solutions/pose_classification.html) | Compares each picture with stored "up" and "down" poses. Needs a few hundred samples per pose, covering camera angles [S] |

| Question | Answer |
|---|---|
| Different how? | Uses the whole body and the shape of the movement, not one angle crossing a limit |
| Helps with | Refused start; first movement (count it a moment later); slow repetitions; small range, as "seen, small" |
| Does not help with | Missing points; an angle the example never showed; stops in mid-movement, in part; whether form is good |
| Live? | Yes in principle. It must wait to see the movement end, so a short delay is unavoidable [I] |
| Size | A few thousand simple sums per picture, far below the pose model; no new model [I]. Not measured |
| Data need | One to a few examples per exercise and camera side |
| Patient's own first repetition | Best fit for that person, but **it cannot prove that the first repetition was the right exercise**. Use a physiotherapist's example to recognise, then the patient's own to adapt [I] |
| False counts | Medium. Sitting down looks like a squat; reaching looks like an arm raise. Needs a "none of these" answer |
| Licences | Method is published, so write our own. [PersonalPT code Apache 2.0](https://github.com/palmex/personalpt); [tslearn BSD](https://github.com/tslearn-team/tslearn). No weights. Examples can be our own recordings |

**Matrix profile** (finds repeated shapes without an example): code is [BSD](https://github.com/stumpy-dev/stumpy/blob/main/LICENSE.txt), and a [streaming version for finding changes of activity](https://www.cs.ucr.edu/~eamonn/Segmentation_ICDM.pdf)
exists. I found no test on exercise counting. It needs at least two repeats, so the first comes late [I]. Offline use only.

### 3. Rhythm of the whole body
| Question | Answer |
|---|---|
| Different how? | Asks "how far through the cycle is the body?" from all points together |
| Evidence for | [Hsu 2021](https://ar5iv.labs.arxiv.org/html/2107.13760), no training: 94-95 % within one on two sets, 88 % on its own videos of 5 adults. Three people squatting seen from left, front and right [S] |
| Evidence against | Scored on complete recordings. Its best window is 256 readings, about **8.5 seconds** at 30 a second [I]. **One test set always has 10 repetitions**, the other mostly (see the trap below) |
| Hidden Markov version | Lin and Kulic, above. The only one here with online patient data, and only 4 patients |
| Self-adjusting rhythm followers | Used for [live walking detection](https://www.mdpi.com/1424-8220/23/12/5500). No exercise-counting evidence found |
| Helps with | Camera angle; steady sets; noticing "a repeated movement is happening and we count nothing" |
| Does not help with | First repetitions, pauses, irregular patients, sets of 1 to 3 |
| Live, size, licence | Late, not instant. Light [I]. No training data or weights; no official code found |
| False counts | High for walking or waving, unless the exercise is also recognised |

### 4. Small trained network on body points
| Source | What it shows |
|---|---|
| [Abedi 2023](https://arxiv.org/abs/2304.09735) | The closest match to our need. On KIMORE (34 patients and 44 healthy people): **92 % within one from depth-camera points, 30 % from points taken from ordinary video**. Squat: 99 % against 39 % [S]. On IntelliRehabDS: about 90 % [S] |
| [LiFT 2025](https://arxiv.org/abs/2506.06480) | Within one fell from **85 % to 72 %** when MediaPipe points replaced a heavier pose model. Needs the complete set first. Trained on always-5 or always-10 sets, it learned to answer that number [S] |
| [Gym thesis 2026](https://amslaurea.unibo.it/id/eprint/39099/) | 96 % at naming an exercise, but in the full system only 73 % of exercises were detected and counts were 2.1 wrong on average; detection fell from about 70 % to 40 % with a front camera [S] |
| [Rehab-Pile 2025](https://arxiv.org/abs/2507.21018) | On new people a small convolution network was best; the joint-graph network (ST-GCN) was **worst, only slightly above chance** at right/wrong [S] |

| Question | Answer |
|---|---|
| Different how? | Learns "resting, moving out, returning, something else" from examples |
| Helps with | Irregular repetitions, pauses, telling other activity apart, if it has seen them |
| Does not help with | Bad points; anything absent from its training |
| Live? | Only if built to look backwards. Most results above use the whole recording or do not say |
| Size | A tiny network should be far lighter than the pose model [I]. Not measured |
| Data need | **The blocker.** Dozens of people, many camera positions, plenty of "not exercising" [I]. Our development set is 23 clips |
| False counts | Lowest potential, but only with many negative examples |
| Licences | [ST-GCN BSD](https://github.com/yysijie/st-gcn), [Rehab-Pile code **GPL-3.0**](https://github.com/MSD-IRIMAS/DeepRehabPile), Abedi no licence found. Avoid others' weights: their training data is mostly non-commercial or unclear |

### 5. Two answers instead of one: "it happened" and "it was done well"
| Source | What it shows |
|---|---|
| [Arogya, Nov 2026 preprint](https://doi.org/10.21203/rs.3.rs-11822923/v1) | **Very close to our design**: MediaPipe plus joint ranges a physiotherapist can edit. Spotting wrong repetitions on new people: balanced accuracy **0.58, where 0.50 is a coin toss**. With laboratory motion capture still only **0.60** [S] |
| [Audit of the same data, Oct 2026](https://arxiv.org/abs/2610.01188) | Ten healthy people **acting** mistakes. Results changed a lot with the scoring method [S] |
| Rehab-Pile | Best network averaged 75 % accuracy on right/wrong tasks; about 5 points lower once uneven classes are allowed for [S] |
| [Stroke study 2025](https://arxiv.org/abs/2506.03752) | 18 real patients, live detection of cheating movements: score (AUC) about 0.72, where 0.5 is chance [S] |
| [IntelliRehabDS](https://www.mdpi.com/2306-5729/6/5/46/htm) | Two trained people agreed on right or wrong only 88 % of the time [S] |

- **Meaning for us [I]:** a better pose model alone will not make form judgement reliable. Simple angle limits, and the extra models tested, do not separate right from wrong well.
- It fixes **no missed movement**. It makes them visible: "8 movements seen, 5 reached the target". Our engine already stores this; the gap is that one rule
  also decides whether to start and whether the view is good enough.
- Live and light: yes. Code: our own. False counts: it adds none, but "seen" must never be shown as "correct".

### 6. Movement from pixels, no skeleton
| Question | Answer |
|---|---|
| Evidence | [GymCam 2018](https://d-scholarship.pitt.edu/36018/), fixed camera in a university gym: 85 % at separating exercise from other activity, counts within **±1.7 on average** [S]. Too loose for sets of 5 to 10 |
| With a skeleton | [Puioio 2023](https://arxiv.org/abs/2308.02420) uses pixel movement **only when a body point is unsure**, and calls it less specific and accurate than pose. 98.9 % on a phone, but 2 people and 450 repetitions [S] |
| Helps with | Calf raises from behind, close-ups, lost points [I] |
| Does not help with | Which exercise, which person, how far |
| Live, size | Yes. Cheap on a small picture [I], but it competes for the phone's main thread. Not measured |
| False counts | Highest: shaking phone, other people, curtains, light |
| Licences | Standard published methods; no training data or weights |
| Verdict | Not a counter. At most a later "something moved here" witness |

### 7. Motion sensors in a phone or watch
| Question | Answer |
|---|---|
| Evidence | [RecoFit 2014](https://www.microsoft.com/en-us/research/?p=317630), arm sensor: within one 93 % of the time [S]. But a [Nov 2026 report](https://arxiv.org/abs/2612.11464): only **8 of 37 complete sessions** logged correctly, and 7 of 37 for a comparable trained network. Offline; gym exercises; the author has a commercial interest in the system [S] |
| Helps with | Camera angle and framing, wherever the sensor sits on the moving limb |
| Does not help with | A wrist watch says little about calf raises, chin tucks or squat depth [I]. Our phone stands still on a shelf, so its own sensor is no use |
| In a browser? | Mostly not. [Bluetooth from a web page](https://developer.mozilla.org/en-US/docs/Web/API/Web_Bluetooth_API) is experimental and [missing on iPhone Safari](https://caniuse.com/web-bluetooth). Needs a watch app |
| Licences | RecoFit data [CDLA-Permissive 2.0](https://github.com/microsoft/Exercise-Recognition-from-Wearable-Sensors) (commercial use allowed); [CaRaCount](https://github.com/bbvisual/CaRaCount) CC BY 4.0. The report's weights are proprietary |
| False counts | Invented sets during rest remain a main failure |

## A trap in the published numbers
**UI-PRMD always has exactly 10 repetitions ([Abedi](https://arxiv.org/abs/2304.09735)), and MM-Fit sets are mostly 10.** In the [Nov 2026 sensor report](https://arxiv.org/abs/2612.11464), simply answering "10" was within one on **138 of 139** MM-Fit sets.
High scores on those two sets therefore prove little. Ours must always include varied counts and clips with none.

## Datasets and commercial use
Licence text only, not legal advice. An open licence also does not settle consent for images of people.

| Dataset | What is in it | Licence found | Use in a product? |
|---|---|---|---|
| [IntelliRehabDS](https://zenodo.org/records/4610859) | 15 patients, 14 healthy; elbow bend, arm raises; depth-camera points; one file per repetition | CC BY 4.0 (stated in the paper) | Yes, with credit |
| [MM-Fit](https://zenodo.org/records/7672767) | Healthy; includes squats, lunges, seated side raises; video, watches | CC BY 4.0 for the video record; the separate labels and points: not found | Video yes; labels check first |
| [Seven fitness exercises](https://data.mendeley.com/datasets/kgbb3yn47p/3) (Aug 2026) | 26 people, includes squat, 3 views, good/bad label per video | CC BY 4.0 | Yes, with credit. No repetition times listed |
| [DynTherapy](https://data.mendeley.com/datasets/hghdm99rwg/1) (2024) | MediaPipe points at start and end poses; arm raises, glute bridge | CC BY 4.0 | Yes, with credit. People not described |
| [MobiPhysio](https://doi.org/10.7910/DVN/XSI0QN) (2026) | Phone video, 3 views, healthy; scored by physiotherapists | Article CC BY; **data licence not confirmed** | Check first |
| [REHAB24-6](https://zenodo.org/records/13305826) | 10 healthy; squat, lunge, arm raise; repetition times | **CC BY-NC 4.0** | **No**, unless licensed by the owner |
| [QEVD / FIT-Coach](https://www.qualcomm.com/content/dam/qcomm-martech/dm-assets/documents/Dataset-Research-License-Feb-25-2025.pdf) | Large fitness video set with coaching | Research only. **Also forbids commercial use of results** | **No**, not even for testing a product |
| [Fit3D](https://fit3d.imar.ro/legal) | Laboratory fitness | Non-commercial; forbids training for commercial use | **No** |
| [UCO rehabilitation](https://github.com/AVAuco/ucophyrehab) | 27 healthy, 5 cameras | On request for research; licence not found | Ask first |
| KIMORE, UI-PRMD | Patients and healthy; 10 healthy | **Could not verify**: one site timed out, the other page is gone | Treat as no |

## Ranked shortlist, for after independent ground truth exists
All limits are **my proposals**, to be frozen before running. Development set only: 22 clips with 72 movements, plus phone sessions and new development recordings.
**First needed:** the roughly 10 minutes of new calf and arm raises already asked for in [DATA-SPLIT](../validation/DATA-SPLIT.md), plus 10 minutes of ordinary movement
(walking, sitting down, reaching, adjusting the phone), and start and end times on the development clips. Maximum two attempts each.

### 1. Example matching as "is this the prescribed exercise now?"
- **Build:** replay saved points one at a time. Body size and position removed. A demonstration example first, the patient's own accepted repetition later. SPRING-style, no fixed window.
  Output is only "movement seen", with start and end. Range and picture quality are judged separately (family 5).
- **Rule:** the example never comes from the clip or person being scored.
- **Compare with** the frozen engine (38 of 72 seen, 5 of 22 clips exact), **and** the simple raw-point check (10 of 22 exact, whole clip at once). If it cannot beat the simple check, it adds nothing.

| Limit | Pass |
|---|---|
| Movements found | at least 54 of 72 (75 %) |
| Clips exact | at least 14 of 22 |
| Extra movements | at most 5 in all 22 clips |
| Ordinary movement, 10 minutes | at most 2 false |
| Wrong exercise shown | at most 5 % accepted |
| Phone sessions counted by a person | 35 of 35, none extra |
| Delay after the movement ends | middle 0.5 s, 95th percentile 1.0 s |

**Stop if** ordinary movement fails twice, whatever the count score.

### 2. Whole-body rhythm as a silent second witness
- **Purpose:** not counting. It notices "repeated movement for some seconds, and the counter shows nothing", so the app can ask for a new position instead of showing zero.
- **Pass:** flags at least 5 of the 6 development clips with 3 or more movements where the engine counted none; at most 1 false flag in 10 minutes of ordinary movement;
  flags within 10 seconds. **Fail:** anything else, or if item 1 already covers these clips.

### 3. A tiny backward-looking network, only once there is data
- **Purpose:** learn rest, out, back and other activity. Start with a small convolution network, not a joint-graph network.
- **Gate before any training:** at least 30 consenting people, each exercise, 3 camera positions, at least a third of the time not exercising, people never split between training and testing.
- **Pass:** on people held out from the development data, at least 10 points more exact sets than item 1, with no more false counts. Otherwise keep item 1, which is simpler to explain.

## Cheapest first test for the other families
Development recordings only, same extra-movement and ordinary-movement limits as item 1. **Not recommended now**; listed so that a later decision starts from fixed limits.

| Family | Test | Pass |
|---|---|---|
| 1. Any repeating action | PoseRAC idea only: score each saved picture as "up" or "down" from our own examples, no outside weights | beats item 1 by 2 or more exact clips |
| 5. Two answers | Two development recordings per exercise, done well and done badly, judged by a physiotherapist who does not see our result | every movement shown as "seen"; agreement on valid at least 80 %, and above always answering the commonest label |
| 6. Pixels | Mean up-and-down pixel movement inside the person's box, on clips where points fail | within one on at least 75 % of them |
| 7. Watch | 10 minutes of arm raises with a watch recording beside the phone | 95 % of movements found, at most 1 false |

## Rejected
| Approach | Why |
|---|---|
| Large video counters (RepNet, TransRAC, ESCounts, DiffRAC) | Whole video, heavy, training rights unclear, weak on short sets |
| Live video-language models | Far too large and slow |
| Pixel movement as the counter | Cannot tell person or exercise; worst false-count risk |
| Matrix profile, rhythm followers as live counters | No exercise-counting evidence found; miss the first repetition |
| Joint-graph networks (ST-GCN) | Slightly above chance on new people in the fairest comparison |
| Watch or phone sensors now | Extra device, not available in iPhone browsers, weak for leg and neck work |
| Lowering range limits to raise the count | Our right and wrong arm raises reach the same height |
| An automatic "correct form" score | About 0.58 to 0.60 balanced accuracy in the closest test |

## What challenges our current beliefs
1. **"The points are good enough" is not safe for a trained model.** Two studies lost a lot when moving from better points to video or MediaPipe points. Our audit says the raw points
   show 13 of 23 missed movements; both can be true, because seeing a large movement needs less quality than learning from it.
2. **A still start may not be necessary.** Sarsfield and Lin recognised repetitions inside a continuous stream. But our own test shows the still start also protects calf raises.
3. **A better pose model will not fix form judgement.** Laboratory motion capture barely helped (0.60 against 0.58).
4. **The obvious first version of example matching has already failed elsewhere** (PersonalRAC). Item 1 may fail too.

## Could not verify
- Full text of Sarsfield, Lin and Kulic, and PersonalPT: I read abstracts and a project page only. Their false-count figures are unknown to me.
- KIMORE and UI-PRMD terms; the licence of RepNet, TransRAC and PoseRAC weights as separate from code; the licence of MM-Fit labels.
- Speed in a phone browser for every approach. All size statements are estimates until measured.
- Whether Abedi's test kept people separate between training and testing; I did not see it stated. If not, its figures are too high.
- Patents. My searches showed US patents on counting repetitions from images, for example [US 11,450,010](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/11450010). I did not read them. Needs a legal check before any build.
