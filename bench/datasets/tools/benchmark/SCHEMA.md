# kynex-obs/1: common observation format (benchmark input)

One gzipped JSON file per sequence (`*.obs.json.gz`). Originals are never modified; adapters only read them.

```jsonc
{
  "format": "kynex-obs/1",
  "dataset": "ui-prmd", "datasetVersion": "Movements.zip (Kinect, Vicon)", "sequence": "m07_s03",
  "participant": "s03", "split": "dev" | "heldout",          // split frozen per participant before any result
  "exercise": { "source": "m07 standing shoulder abduction", "kynex": "shoulder-abduction" | null, "equivalence": "..." },
  "camera": { "id": "kinect-v2", "kind": "depth-skeleton" | "rgb" | "mocap", "calibration": null, "image": null | { "w": 0, "h": 0 } },
  "coords": { "system": "Kinect camera, x left, y up, z away (assumed; checked: head above feet)", "units": "cm (inferred) | mm | m | px",
              "verified": false, "dims": 3, "degenerateAxes": ["z"] },
  "joints": ["Waist", "..."],                                  // the dataset's OWN joint names, never renamed
  "mapping": { "Left upper arm": { "mp": 11, "kind": "equivalent" | "approximate" | "estimated" } },
  "frames": [{ "t": 0, "kp3d": [[x, y, z] | null], "kp2d": null, "vis": null, "conf": null }],
  "reps": { "count": 10, "boundaries": null, "provenance": "protocol (paper + Data Description), not per-file annotation" },
  "labels": { "form": "correct" },
  "provenance": { "groundTruth": "Kinect v2 skeleton (sensor algorithm; independent of MediaPipe; not gold standard)", "annotator": "dataset authors" },
  "licence": { "name": "ODC PDDL 1.0", "verified": true, "commercialUse": true, "source": "registry.json" }
}
```

Rules:
- `kp2d` is used only when it is image-space truth (pixels plus image size). A projection of mocap is never stored as 2D truth.
- `mapping.kind`:
  - `equivalent` is the only kind that metrics treat as the same anatomical point.
  - `approximate` and `estimated` are reported separately or excluded.
  - Unmapped markers stay under their own names.
- Units are recorded together with whether they were verified. MPJPE in millimetres is reported only when `units` is physical and verified.
- Repetition counts or boundaries come only from independent labels (`reps.provenance`), never from a pose model.
