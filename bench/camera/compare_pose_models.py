"""DEVELOPMENT ONLY: compare RTMW3D (offline laptop run, .npz) with MediaPipe
Pose (kynex-diag-pf/1, .pf.json.gz) on the same clips.

Both were produced from identical frames (ffmpeg -vf fps=15 -q:v 3), so frame
i of one is frame i of the other; timestamps are checked, not assumed.

Per clip, over frames where both models found a person:
  - person found %, per model
  - 2D agreement: median distance between the two models' body joints
    (shoulders, elbows, wrists, hips, knees, ankles), as % of torso length
  - joint-angle agreement in the image plane (knees, elbows, hips,
    shoulders): median |difference| in degrees
  - jitter: median frame-to-frame acceleration of the same joints (% torso
    per frame^2) for each model; lower = steadier
Neither model is ground truth: a difference shows disagreement, not error.

Usage: python3 compare_pose_models.py <rtmw3d_dir> <mediapipe_dir> <out.md>
"""
import gzip
import json
import os
import sys

import numpy as np

# MediaPipe indices and the matching COCO-WholeBody indices
MP = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]
WB = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
NAMES = ["L shoulder", "R shoulder", "L elbow", "R elbow", "L wrist",
         "R wrist", "L hip", "R hip", "L knee", "R knee", "L ankle",
         "R ankle"]
# angles as (a, vertex, b) in the 12-joint list above
ANGLES = {"L knee": (6, 8, 10), "R knee": (7, 9, 11), "L elbow": (0, 2, 4),
          "R elbow": (1, 3, 5), "L hip": (0, 6, 8), "R hip": (1, 7, 9),
          "L shoulder": (6, 0, 2), "R shoulder": (7, 1, 3)}


def load_mp(path, n_expected):
    d = json.load(gzip.open(path))
    T = len(d["frames"])
    xy = np.full((T, 12, 2), np.nan)
    vis = np.zeros((T, 12))
    t = np.zeros(T)
    for i, fr in enumerate(d["frames"]):
        t[i] = fr[0]
        if len(fr) < 2:
            continue
        aspect = fr[1]
        L = np.array(fr[2:2 + 165]).reshape(33, 5)
        xy[i] = L[MP, :2] * [aspect, 1.0]  # square pixels, height = 1
        vis[i] = L[MP, 3]
    return t, xy, vis


def load_rt(path):
    d = np.load(path)
    meta = json.loads(str(d["meta"]))
    w, h = float(meta["width"]), float(meta["height"])
    xy = d["kp2d"][:, WB, :] / h  # square pixels, height = 1
    return d["t_ms"], xy, d["scores"][:, WB], d["pose_ms"]


def angle(xy, a, v, b):
    u, w = xy[:, a] - xy[:, v], xy[:, b] - xy[:, v]
    cos = (u * w).sum(-1) / (np.linalg.norm(u, axis=-1) *
                              np.linalg.norm(w, axis=-1) + 1e-9)
    return np.degrees(np.arccos(np.clip(cos, -1, 1)))


def torso(xy):
    sh = (xy[:, 0] + xy[:, 1]) / 2
    hp = (xy[:, 6] + xy[:, 7]) / 2
    return np.linalg.norm(sh - hp, axis=-1)


def jitter(xy, tl, ok):
    acc = xy[2:] - 2 * xy[1:-1] + xy[:-2]
    m = ok[2:] & ok[1:-1] & ok[:-2]
    if m.sum() < 3:
        return None
    a = np.linalg.norm(acc[m], axis=-1) / tl[1:-1][m, None]
    return float(np.median(a) * 100)


def compare(rt_path, mp_path):
    t1, a, sa, pose_ms = load_rt(rt_path)
    t2, b, sb = load_mp(mp_path, len(t1))
    n = min(len(t1), len(t2))
    if abs(len(t1) - len(t2)) > 1:
        return {"error": f"frame counts differ: {len(t1)} vs {len(t2)}"}
    a, b, sa, sb, t1, t2 = a[:n], b[:n], sa[:n], sb[:n], t1[:n], t2[:n]
    tmax = float(np.abs(t1 - t2).max())
    fa = np.isfinite(a[:, 0, 0])
    fb = np.isfinite(b[:, 0, 0])
    both = fa & fb
    res = {"frames": n, "max_timestamp_diff_ms": tmax,
           "rtmw3d_person_pct": round(100 * fa.mean(), 1),
           "mediapipe_person_pct": round(100 * fb.mean(), 1),
           "both_pct": round(100 * both.mean(), 1),
           "rtmw3d_pose_ms_median": float(np.nanmedian(pose_ms))
           if np.isfinite(pose_ms).any() else None}
    if both.sum() < 5:
        return res
    tl = torso(b)
    dist = np.linalg.norm(a - b, axis=-1)[both] / tl[both, None] * 100
    res["joint_dist_pct_torso_median"] = round(float(np.median(dist)), 1)
    res["joint_dist_pct_torso_p90"] = round(float(np.percentile(dist, 90)),
                                            1)
    res["per_joint_median"] = {NAMES[j]: round(float(np.median(dist[:, j])),
                                               1) for j in range(12)}
    res["angle_abs_diff_deg_median"] = {
        k: round(float(np.median(np.abs(angle(a, *v) - angle(b, *v))[both])),
                 1) for k, v in ANGLES.items()}
    res["jitter_rtmw3d"] = jitter(a, tl, both)
    res["jitter_mediapipe"] = jitter(b, tl, both)
    return res


def main():
    rt_dir, mp_dir, out = sys.argv[1:4]
    rows, all_res = [], {}
    for f in sorted(os.listdir(rt_dir)):
        if not f.endswith(".npz") or ".partial" in f:
            continue
        cid = f[:-4]
        mp = os.path.join(mp_dir, cid + ".pf.json.gz")
        if not os.path.exists(mp):
            all_res[cid] = {"error": "no MediaPipe extraction"}
            continue
        r = compare(os.path.join(rt_dir, f), mp)
        all_res[cid] = r
        if "error" in r:
            continue
        ang = r.get("angle_abs_diff_deg_median", {})
        rows.append(
            f"| {cid} | {r['frames']} | {r['rtmw3d_person_pct']} | "
            f"{r['mediapipe_person_pct']} | "
            f"{r.get('joint_dist_pct_torso_median', '–')} / "
            f"{r.get('joint_dist_pct_torso_p90', '–')} | "
            f"{ang.get('L knee', '–')} / {ang.get('R knee', '–')} | "
            f"{ang.get('L elbow', '–')} / {ang.get('R elbow', '–')} | "
            f"{r.get('jitter_rtmw3d') and round(r['jitter_rtmw3d'], 2)} / "
            f"{r.get('jitter_mediapipe') and round(r['jitter_mediapipe'], 2)}"
            f" | {r['rtmw3d_pose_ms_median'] and round(r['rtmw3d_pose_ms_median'])} |")
    md = ["# RTMW3D vs MediaPipe Pose: landmark agreement on identical frames",
          "",
          "Neither model is ground truth; differences are disagreement, not "
          "error. Distances in % of torso length (MediaPipe's).", "",
          "| clip | frames | RTMW3D person % | MediaPipe person % | joint "
          "distance median / p90 | knee angle diff L / R (deg) | elbow angle "
          "diff L / R (deg) | jitter RTMW3D / MediaPipe | RTMW3D ms |",
          "|---|---|---|---|---|---|---|---|---|", *rows, ""]
    for cid, r in all_res.items():
        if "error" in r:
            md.append(f"- {cid}: {r['error']}")
    open(out, "w").write("\n".join(md) + "\n")
    json.dump(all_res, open(out.replace(".md", ".json"), "w"), indent=1)
    print("\n".join(md))


if __name__ == "__main__":
    main()
