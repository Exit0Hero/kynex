"""DEVELOPMENT ONLY: convert RTMW3D results (from the offline laptop
evaluation, results/<phase>/<clip>.npz) into the kynex-diag-pf/1 landmark
format that bench/camera/eval-videos.ts replays through the patient engine.

RTMW3D gives 133 COCO-WholeBody keypoints; the engine expects MediaPipe's 33.
Mapping (subject's left/right throughout):
  body 0-16 -> MediaPipe nose, eyes, ears, shoulders, elbows, wrists, hips,
  knees, ankles; feet 17-22 -> foot index (big toe) and heel; face 68-point
  corners -> eye inner/outer and mouth; hand 21-point -> pinky/index knuckles
  and thumb.

Coordinates:
  image landmarks: kp2d / (width, height); visibility = presence = score
  clipped to [0, 1] (RTMW3D scores are not calibrated like MediaPipe's).
  world landmarks: metres, hip-centred, x right, y down. rtmlib decodes z on a
  384-bin axis spanning 2 * 2.1745 m, so one crop pixel = 0.011325 m; x and y
  use the same scale. This is an ASSUMPTION about the model's training
  normalisation, recorded with every output.
  z sign: rtmlib's z grows TOWARDS the camera, MediaPipe's grows away, so the
  default --z-sign is -1. Evidence (sandbox, 2 clips, MediaPipe as reference,
  not ground truth): side-view Squat (8), left minus right shoulder depth is
  MediaPipe +0.357 m, RTMW3D -0.204 (flipped: +0.204); the right side, which
  faces the camera, also has the higher RTMW3D scores. Note RTMW3D's depth
  separation was weak there (hips 0.000, ankles 0.011 vs MediaPipe 0.24-0.25).

Usage: python3 rtmw3d_to_pf.py <results/phase> <out_dir> [--z-sign 1|-1]
"""
import gzip
import json
import os
import sys

import numpy as np

Z_RANGE = 2.1744869
M_PER_CROP_PX = 2 * Z_RANGE / 384.0
CROP_W, CROP_H = 288, 384
F, LH, RH = 23, 91, 112  # face, left hand, right hand offsets

# MediaPipe index -> COCO-WholeBody index
MP_FROM_WB = [
    0,            # 0 nose
    F + 42,       # 1 left eye inner   (68-pt face: 42-47 = subject's left eye)
    1,            # 2 left eye
    F + 45,       # 3 left eye outer
    F + 39,       # 4 right eye inner  (36-41 = subject's right eye)
    2,            # 5 right eye
    F + 36,       # 6 right eye outer
    3, 4,         # 7, 8 ears
    F + 54,       # 9 mouth left
    F + 48,       # 10 mouth right
    5, 6, 7, 8, 9, 10,   # 11-16 shoulders, elbows, wrists
    LH + 17, RH + 17,    # 17, 18 pinky knuckle
    LH + 5, RH + 5,      # 19, 20 index knuckle
    LH + 2, RH + 2,      # 21, 22 thumb
    11, 12, 13, 14, 15, 16,  # 23-28 hips, knees, ankles
    19, 22,       # 29, 30 heels
    17, 20,       # 31, 32 foot index (big toe)
]


def crop_px_size(bbox):
    """Image pixels per crop pixel, as rtmlib's top-down affine computes it."""
    bw = (bbox[2] - bbox[0]) * 1.25
    bh = (bbox[3] - bbox[1]) * 1.25
    aspect = CROP_W / CROP_H
    if bw > bh * aspect:
        bh = bw / aspect
    return bh / CROP_H


def convert(npz_path, z_sign=-1.0):
    d = np.load(npz_path)
    meta = json.loads(str(d["meta"]))
    w, h = float(meta["width"]), float(meta["height"])
    frames = []
    for i in range(len(d["t_ms"])):
        t = int(d["t_ms"][i])
        k2, k3, sc, bb = d["kp2d"][i], d["kp3d"][i], d["scores"][i], d["bbox"][i]
        if not np.isfinite(k2[0, 0]) or not np.isfinite(bb[0]):
            frames.append([t])
            continue
        s = float(crop_px_size(bb))
        hip2 = (k2[11] + k2[12]) / 2
        hipz = (k3[11, 2] + k3[12, 2]) / 2
        out = [t, round(w / h, 4)]
        world = []
        for j in MP_FROM_WB:
            v = float(np.clip(sc[j], 0, 1))
            wx = float(k2[j, 0] - hip2[0]) / s * M_PER_CROP_PX
            wy = float(k2[j, 1] - hip2[1]) / s * M_PER_CROP_PX
            wz = z_sign * float(k3[j, 2] - hipz)
            nz = wz / M_PER_CROP_PX * s / w
            out += [round(float(k2[j, 0]) / w, 4),
                    round(float(k2[j, 1]) / h, 4),
                    round(float(nz), 4), round(v, 4), round(v, 4)]
            world += [round(float(wx), 4), round(float(wy), 4),
                      round(float(wz), 4), round(v, 4)]
        frames.append(out + world)
    pose_ms = d["pose_ms"]
    return {"format": "kynex-diag-pf/1", "source": meta["file"],
            "fps": int(meta["fps"]), "frames": frames,
            "detectMs": [None if not np.isfinite(x) else round(float(x), 1)
                         for x in pose_ms],
            "meta": {**meta, "model": "rtmw3d-x (converted)",
                     "conversion": "bench/camera/rtmw3d_to_pf.py",
                     "worldScaleAssumption": f"{M_PER_CROP_PX:.6f} m per crop px",
                     "zSign": z_sign}}


def main():
    src, dst = sys.argv[1], sys.argv[2]
    z_sign = float(sys.argv[sys.argv.index("--z-sign") + 1]) \
        if "--z-sign" in sys.argv else -1.0
    os.makedirs(dst, exist_ok=True)
    for f in sorted(os.listdir(src)):
        if not f.endswith(".npz") or f.endswith(".partial.npz"):
            continue
        pf = convert(os.path.join(src, f), z_sign)
        cid = f[:-4]
        with gzip.open(os.path.join(dst, cid + ".pf.json.gz"), "wt") as g:
            json.dump(pf, g)
        n = sum(1 for fr in pf["frames"] if len(fr) > 1)
        print(f"{cid}\t{len(pf['frames'])} frames\t{n} with person")


if __name__ == "__main__":
    main()
