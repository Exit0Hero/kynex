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
