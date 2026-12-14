"""Adapter + pilot metrics for the synchronized marker-based / markerless dataset
(Zenodo 18399031, CC BY 4.0, DOI 10.5281/zenodo.18399031).

What the release contains (verified locally, 2026-12-13):
  02: OptiTrack TRC, 120 Hz, 39 Plug-in-Gait-style surface markers, metres.
  03: YOLOv8 COCO-17 2D keypoints (pixels) from smartphone video, front + side, 30 Hz.
  No RGB video, no calibration, no synchronisation file. So Kynex's own pose model
  cannot be run on this dataset; the camera side here is the publisher's YOLOv8.

Mapping (documented, all 'approximate'):
  hip   : optical = Harrington (2007) hip-joint-centre regression from LASI/RASI/LPSI/RPSI
          YOLO    = COCO hip keypoint (11 L / 12 R)
  knee  : optical = LKNE/RKNE lateral-epicondyle marker (not the joint centre)
          YOLO    = COCO knee (13/14)
  ankle : optical = LANK/RANK lateral-malleolus marker
          YOLO    = COCO ankle (15/16)
Knee flexion = 180 - angle(hip, knee, ankle). Optical is 3D; YOLO is a 2D projection
(side view only is compared; a 2D angle approximates the sagittal angle there).

Synchronisation: not documented. The time offset is ESTIMATED by cross-correlating
the optical knee-flexion signal (resampled to the 30 Hz video clock) against YOLO;
the estimate, its correlation and its stability (first vs second half) are reported.

Split (frozen 2026-12-13, by participant): dev = 1..14, held-out = 15..21.
Usage: python -I adapter_optitrack.py <dataset_dir> <out_json> <participant> [<participant> ...]
"""
import sys, io, json, zipfile, math
import numpy as np

DEV = set(range(1, 15))
Z2, Z3 = "02_marker_based_data.zip", "03_markerless_data.zip"
COCO = {"L": (11, 13, 15), "R": (12, 14, 16)}
CONF = 0.5
SYNC_R = 0.8  # pilot gate: sync estimate accepted only if r >= 0.8 and both halves agree within 2 frames
MAX_LAG_S = 30
FPS_VIDEO = 30.0


def read_trc(raw: bytes):
    lines = raw.decode("utf-8", "replace").splitlines()
    rate = float(lines[2].split("\t")[0])
    names = [n for n in lines[3].split("\t")[2:] if n.strip()]
    rows = [l.split("\t") for l in lines[5:] if l.strip()]
    ncol = 2 + 3 * len(names)
    a = np.full((len(rows), ncol), np.nan)
    for i, r in enumerate(rows):
        for j, v in enumerate(r[:ncol]):
            if v.strip():
                a[i, j] = float(v)
    t = a[:, 1]
    m = {n: a[:, 2 + 3 * k: 5 + 3 * k] * 1000.0 for k, n in enumerate(names)}  # metres -> mm
    return rate, t, m


def harrington_hjc(m):
    lasi, rasi, lpsi, rpsi = m["LASI"], m["RASI"], m["LPSI"], m["RPSI"]
    o = (lasi + rasi) / 2
    psis = (lpsi + rpsi) / 2
    lat = rasi - lasi
    pw = np.linalg.norm(lat, axis=1, keepdims=True)
    lat = lat / pw
    ant = o - psis
    ant = ant - (ant * lat).sum(1, keepdims=True) * lat
    pd = np.linalg.norm(o - psis, axis=1, keepdims=True)
    ant = ant / np.linalg.norm(ant, axis=1, keepdims=True)
    up = np.cross(lat, ant)
    base = o + ant * (-0.24 * pd - 9.9) + up * (-0.30 * pw - 10.9)
    off = lat * (0.33 * pw + 7.3)
    return {"R": base + off, "L": base - off}, float(np.nanmedian(pw)), float(np.nanmedian(pd))


def angle(a, b, c):
    u, v = a - b, c - b
    nu, nv = np.linalg.norm(u, axis=1), np.linalg.norm(v, axis=1)
    cosv = np.clip((u * v).sum(1) / np.where(nu * nv > 1e-9, nu * nv, np.nan), -1, 1)
    return np.degrees(np.arccos(cosv))


def read_yolo(raw: bytes):
    import csv
    rd = csv.DictReader(io.StringIO(raw.decode("utf-8", "replace")))
    rows = [(int(r["frame"]), int(r["person"]), int(r["keypoint"]), float(r["x"]), float(r["y"]), float(r["confidence"])) for r in rd]
    persons = {}
    for f, p, k, x, y, c in rows:
        if c >= CONF:
            persons[p] = persons.get(p, 0) + 1
    primary = max(persons, key=persons.get) if persons else 0
    nf = max(r[0] for r in rows) + 1
    kp = np.full((nf, 17, 3), np.nan)
    for f, p, k, x, y, c in rows:
        if p == primary:
            kp[f, k] = (x, y, c)
    return kp, primary, len(persons)


def flex(series):
    return 180.0 - series


def peaks(sig, hz, min_sep_s=1.0):
    s = np.nan_to_num(sig, nan=np.nanmin(sig))
    lo, hi = np.percentile(s, 10), np.percentile(s, 95)
    thr = lo + 0.5 * (hi - lo)
    out, last = [], -1e9
    for i in range(1, len(s) - 1):
        if s[i] >= thr and s[i] >= s[i - 1] and s[i] > s[i + 1]:
            if i - last >= min_sep_s * hz:
                out.append(i); last = i
            elif s[i] > s[out[-1]]:
                out[-1] = i; last = i
    return out


def xcorr_lag(ref, sig, max_lag):
    a = (ref - np.nanmean(ref)) / np.nanstd(ref)
    b = (sig - np.nanmean(sig)) / np.nanstd(sig)
    best = (None, -2.0)
    for L in range(-max_lag, max_lag + 1):
        # pairs optical a[i + L] with video b[i]
        x, y = (a[L:], b) if L >= 0 else (a, b[-L:])
        n = min(len(x), len(y)); x, y = x[:n], y[:n]
        ok = ~(np.isnan(x) | np.isnan(y))
        if ok.sum() < 300:
            continue
        r = float(np.corrcoef(x[ok], y[ok])[0, 1])
        if r > best[1]:
            best = (L, r)
    return best


def run(ds, part, ex):
    z2, z3 = zipfile.ZipFile(f"{ds}/{Z2}"), zipfile.ZipFile(f"{ds}/{Z3}")
    tn = f"02_marker-based_data/{part}/{ex}.trc"
    if tn not in z2.namelist():
        return {"participant": part, "exercise": ex, "blocker": "no TRC for this participant/exercise"}
    rate, t, m = read_trc(z2.read(tn))
    hjc, pw, pdep = harrington_hjc(m)
    res = {"participant": part, "split": "dev" if part in DEV else "heldout", "exercise": ex,
           "optical": {"rate_hz": rate, "frames": len(t), "duration_s": round(float(t[-1] - t[0]), 2),
                       "pelvis_width_mm": round(pw, 1), "pelvis_depth_mm": round(pdep, 1)}, "legs": {}}
    yn = f"03_markerless_data/{part}/side/{ex}.csv"
    kp, primary, npers = read_yolo(z3.read(yn))
    res["yolo_side"] = {"frames": len(kp), "duration_s": round(len(kp) / FPS_VIDEO, 2), "persons_seen": npers, "primary_person": primary}
    tv = np.arange(len(kp)) / FPS_VIDEO
    for side in ("L", "R"):
        knee, ank = m[f"{side}KNE"], m[f"{side}ANK"]
        of = flex(angle(hjc[side], knee, ank))
        thigh = np.linalg.norm(hjc[side] - knee, axis=1); shank = np.linalg.norm(knee - ank, axis=1)
        ih, ik, ia = COCO[side]
        conf = np.nanmin(kp[:, [ih, ik, ia], 2], axis=1)
        good = conf >= CONF
        yf = flex(angle(kp[:, ih, :2], kp[:, ik, :2], kp[:, ia, :2]))
        yf[~good] = np.nan
        # optical resampled onto the 30 Hz video clock (optical t0 = video t0 before lag)
        ok = ~np.isnan(of)
        of30 = np.interp(tv, t[ok] - t[0], of[ok], left=np.nan, right=np.nan)
        lag, r = xcorr_lag(of30, yf, int(MAX_LAG_S * FPS_VIDEO))
        half = len(tv) // 2
        lag1, r1 = xcorr_lag(of30[:half], yf[:half], int(MAX_LAG_S * FPS_VIDEO))
        lag2, r2 = xcorr_lag(of30[half:], yf[half:], int(MAX_LAG_S * FPS_VIDEO))
        leg = {"yolo_coverage": round(float(good.mean()), 3), "yolo_mean_conf": round(float(np.nanmean(conf)), 3),
               "sync": {"lag_frames": lag, "lag_s": None if lag is None else round(lag / FPS_VIDEO, 3), "r": round(r, 3),
                        "lag_first_half": lag1, "lag_second_half": lag2, "r_halves": [round(r1, 3), round(r2, 3)]},
               "optical_bone_cv": {"thigh": round(float(np.nanstd(thigh) / np.nanmean(thigh)), 4),
                                   "shank": round(float(np.nanstd(shank) / np.nanmean(shank)), 4),
                                   "thigh_mm": round(float(np.nanmean(thigh)), 1), "shank_mm": round(float(np.nanmean(shank)), 1)}}
        if lag is not None:
            # optical sample for video frame i is at optical time tv[i] + lag/30 (lag>0: optical leads video)
            ofa = np.interp(tv + lag / FPS_VIDEO, t[ok] - t[0], of[ok], left=np.nan, right=np.nan)
            e = yf - ofa
            v = ~np.isnan(e)
            ae = np.abs(e[v])
            leg["knee_flexion_error_deg"] = {"n": int(v.sum()), "mae": round(float(ae.mean()), 2), "bias": round(float(e[v].mean()), 2),
                                             "p50": round(float(np.percentile(ae, 50)), 2), "p90": round(float(np.percentile(ae, 90)), 2),
                                             "max": round(float(ae.max()), 2)}
            leg["optical_flex_range_deg"] = [round(float(np.nanpercentile(ofa, 5)), 1), round(float(np.nanpercentile(ofa, 95)), 1)]
            po = peaks(ofa, FPS_VIDEO); py = peaks(yf, FPS_VIDEO)
            used, dt, damp = set(), [], []
            for i in po:
                c = [j for j in py if j not in used and abs(j - i) <= FPS_VIDEO * 0.75]
                if c:
                    j = min(c, key=lambda j: abs(j - i)); used.add(j)
                    dt.append((j - i) / FPS_VIDEO * 1000); damp.append(yf[j] - ofa[i])
            leg["peaks"] = {"optical": len(po), "yolo": len(py), "matched": len(dt),
                            "timing_ms_mean_abs": round(float(np.mean(np.abs(dt))), 1) if dt else None,
                            "amplitude_err_deg_mean": round(float(np.mean(damp)), 2) if damp else None}
        res["legs"][side] = leg
    res["primary_leg"] = max(res["legs"], key=lambda s: res["legs"][s]["yolo_mean_conf"])
    return res


if __name__ == "__main__":
    ds, out, parts = sys.argv[1], sys.argv[2], [int(p) for p in sys.argv[3:]]
    held = [p for p in parts if p not in DEV]
    if held:
        sys.exit(f"refusing held-out participants {held}")
    results = []
    for p in parts:
        for ex in ("Squat", "Lunges"):
            best = None
            for fps in (30.0, 60.0):  # publisher states 30 Hz; 60 is tested because some files are twice as long
                globals()["FPS_VIDEO"] = fps
                r = run(ds, p, ex)
                if "blocker" in r:
                    best = r; break
                r["video_fps_assumed"] = fps
                q = r["legs"][r["primary_leg"]]["sync"]["r"]
                if best is None or q > best["legs"][best["primary_leg"]]["sync"]["r"]:
                    best = r
            if "blocker" not in best:
                s = best["legs"][best["primary_leg"]]["sync"]
                h = [s["lag_first_half"], s["lag_second_half"]]
                best["sync_accepted"] = bool(s["r"] >= SYNC_R and None not in h and abs(h[0] - h[1]) <= 2 and abs(h[0] - s["lag_frames"]) <= 2)
            results.append(best)
    json.dump({"dataset": "zenodo-18399031", "conf_threshold": CONF, "results": results}, open(out, "w"), indent=1)
    for r in results:
        if "blocker" not in r: print("fps", r["video_fps_assumed"], "SYNC_ACCEPTED" if r["sync_accepted"] else "SYNC_REJECTED", end=" ")
        if "blocker" in r:
            print(r["participant"], r["exercise"], r["blocker"]); continue
        L = r["legs"][r["primary_leg"]]; k = L.get("knee_flexion_error_deg", {})
        print(r["participant"], r["exercise"], "leg", r["primary_leg"], "dur opt/vid", r["optical"]["duration_s"], r["yolo_side"]["duration_s"],
              "lag", L["sync"]["lag_s"], "r", L["sync"]["r"], "halves", L["sync"]["lag_first_half"], L["sync"]["lag_second_half"],
              "cov", L["yolo_coverage"], "MAE", k.get("mae"), "bias", k.get("bias"), "p90", k.get("p90"), "peaks", L.get("peaks"),
              "boneCV", L["optical_bone_cv"]["thigh"], L["optical_bone_cv"]["shank"])
