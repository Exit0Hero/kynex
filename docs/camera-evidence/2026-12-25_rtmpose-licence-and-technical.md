# RTMPose: licence and technical investigation (25 Dec 2026)

Owner instruction (25 Dec 2026): "Continue the RTMPose licensing and technical investigation. Do not integrate
commercially restricted weights or training assets."

Evidence tier: SOURCE (official READMEs, dataset pages and issue threads, read 25 Dec 2026). Nothing was downloaded.

## Conclusion

**No published RTMPose body model can be integrated under the owner's rule.**

- The code (MMPose, rtmlib) is Apache-2.0. **No licence is granted for the weights**: rtmlib sends users to the
  training datasets' own terms.
- The "COCO" models are not COCO-only. Every file is named `…pt-aic-coco…`, so they were pretrained on AI Challenger
  plus COCO, and AI Challenger has no terms we could find.
- Every model with foot points (Halpe26 and Body7, which are also the only official ONNX files) was trained on 7
  datasets, including:
  - MPII ("Commercial use is not allowed", MPI's own page);
  - sub-JHMDB (film and YouTube clips, non-commercial);
  - CrowdPose, Halpe and PoseTrack18 (no stated licence; images inherit MPII, AIC or Flickr terms).
- The rtmlib maintainer, asked about commercial use: "I have not checked their commercial licenses one by one"
  (rtmlib issue 65).
- RTMW3D (3D) is trained on data that includes COCO-WholeBody ("ONLY for research and non-commercial use"), so it is
  excluded too.

| Dataset | Status |
|---|---|
| COCO | annotations CC BY 4.0; Flickr images under mixed licences (the same caveat as every COCO model) |
| AI Challenger | no terms found: treat as restricted |
| MPII | non-commercial |
| sub-JHMDB | non-commercial or unclear |
| CrowdPose, Halpe, PoseTrack18 | no licence; inherit the above |
| OCHuman | used for evaluation only (does not affect the weights) |

## Technical points (for the record)

- **How it works:** top-down. It needs a separate person detector, then a 256x192 crop.
  - Decoding is a cheap 1-D argmax.
  - RTMPose-s is about 22 MB (0.68 GFLOPs); RTMPose-t about 13 MB (0.36 GFLOPs).
  - There are no published browser or phone numbers. ONNX Runtime Web's WebGPU support is still marked experimental.
- **2-D only.** Compared with MediaPipe it loses:
  - the 3-D world points our angle maths uses;
  - out-of-plane angles (knee valgus seen from the front, hip rotation, trunk rotation);
  - the per-point presence signal our safety gates rely on.

  Every angle would need a strict side-on view or a separate 2-D-to-3-D model, which would itself need clean
  training data.

## What would be allowed, and the decision it needs

1. **Offline research only, if the owner approves (owner's decision):**
   - download RTMPose-s into a research folder outside the app and repo;
   - run it in Python on our recordings;
   - compare 2-D knee and hip angles, wobble, occlusion recovery and rep counts against MediaPipe Full, projected to
     2-D;
   - ship nothing.
2. **If it clearly beats MediaPipe:** the next step would be a clean-retrain project (COCO CC BY 4.0 annotations plus
   our own consented, annotated recordings, and a clean backbone), or a written licence from the dataset owners.
3. **If it does not beat MediaPipe:** RTMPose is closed. MediaPipe's Apache-2.0 model card, 3-D points and feet keep
   it ahead.

**Status:** integration blocked by licence. Research comparison not started; it needs the owner's approval.

---

## Commercially usable alternatives (owner instruction 25 Dec 2026: "Continue investigating commercially usable alternatives")

SOURCE only (model cards, licence files and dataset pages, read 25 Dec 2026). Nothing was downloaded.

| Model | Weights / code licence | Training data | Verdict |
|---|---|---|---|
| **MediaPipe Pose Lite / Full / Heavy (current family)** | Apache-2.0 (model card) | Google's own consented smartphone images (30 000 AR + 85 000 fitness); depth from Google's own GHUM body model, not SMPL | **Clear** |
| MoveNet Lightning / Thunder | Apache-2.0 | COCO + "Active" frames sampled from YouTube fitness videos | Unclear |
| YOLO-pose (Ultralytics) | AGPL-3.0 or a paid Enterprise licence | COCO | Restricted |
| YOLO-NAS-Pose | Deci licence (no production use) | COCO | Restricted |
| PP-TinyPose | Apache code | COCO + AI Challenger | Restricted |
| Lightweight OpenPose | Apache code; weights licence not stated | COCO | Unclear |
| ViTPose / ViTPose++ | Apache code; no weights licence | COCO only, or COCO + AIC + MPII | Unclear / restricted; too heavy for a phone browser anyway |
| DWPose | Apache code | COCO + UBody | Restricted / unclear |
| Sapiens (Meta) | CC BY-NC 4.0 | 300 M web images | Restricted |
| NVIDIA BodyPoseNet | NGC terms; tied to the TAO toolkit | Open Images | Unclear; not a web target |
| SynthMoCap, BEDLAM (synthetic data) | Non-commercial dataset licences | Synthetic, built on SMPL / AMASS | Restricted |
| PeopleSansPeople (Unity) | Generator Apache; no weights released | Synthetic | Unclear |

**Findings:**
- **No model family outside MediaPipe passes the owner's rule.** Every COCO-trained model inherits COCO's mixed
  Flickr image licences, some of which are NonCommercial. That is "unverifiable" under the rule, unless the owner
  accepts COCO as a known industry risk.
- **The current model has the cleanest provenance of anything reviewed:** consented, in-house data and an Apache
  licence.
- **One caution from Google's own card:** it lists multiple people, people over 4 m away and identity recognition as
  out of scope, and says the primary intended application is entertainment. That reads as a description, not a
  restriction, but it should be known for a medical-adjacent use.
- **Clear comparisons available without new licence risk:**
  - **Heavy** (accuracy ceiling): card score 94.2 % against Full's 91.8 %, at about half the frame rate. On 25 Dec it
    counted no better than Full and read an overhead arm 20° low (`bench/results/2026-12-25-primary-model`).
  - **Lite** (speed): it is in the phone session.
- **MoveNet** is already an optional verifier behind test switches. It would only become a candidate if the owner
  accepted the COCO and YouTube data risk.

**Decision needed from the owner only if a non-Google model is wanted:** whether COCO-trained weights are
acceptable. Until then, MediaPipe stays the only family used.

**Consistency note:** NanoDet-Plus, the person detector the owner approved on 25 Dec, is also trained on COCO only,
so it carries the same image-licence caveat (recorded in `2026-12-25_light-detector-criteria.md`). If COCO-trained
weights are judged unacceptable for shipping, that applies to the detector too. The detector is test-only today, and
the hybrid that uses it failed its gates (`2026-12-25_hybrid-detector-criteria.md`).
