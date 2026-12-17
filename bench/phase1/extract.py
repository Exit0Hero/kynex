"""Offline CPU reference extraction for approved clips. Frame times come from video PTS."""
import hashlib, json, sys, time
from pathlib import Path

def digest(p):
    with open(p, "rb") as fp:
        return hashlib.file_digest(fp,"sha256").hexdigest()

def extract(row, model):
    if row.get("permission") != "approved" or not row.get("permissionRef") or row.get("reviewedLiveAction") is not True:
        raise ValueError("Requires documented permission and live-action review")
    if digest(row["video"]) != row["sha256"]:
        raise ValueError("Source mismatch")
    if digest(model) != "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1":
        raise ValueError("Expected Kynex Pose Full asset")
    import av
    import mediapipe as mp
    vision = mp.tasks.vision
    opts = vision.PoseLandmarkerOptions(base_options=mp.tasks.BaseOptions(model_asset_path=str(model)),
        running_mode=vision.RunningMode.VIDEO, num_poses=1)
    frames, timings = [], []
    with av.open(row["video"]) as video, vision.PoseLandmarker.create_from_options(opts) as detector:
        for frame in video.decode(video=0):
            if getattr(frame,"rotation",0) or int(video.streams.video[0].metadata.get("rotate",0)):
                raise ValueError("Normalise rotation and recheck source before replay")
            if frame.time is None: raise ValueError("No video timestamp")
            if not frames:
                origin = frame.time
                aspect = frame.width/frame.height
            t = round((frame.time-origin)*1000)
            if frames and (t <= frames[-1]["t"] or abs(aspect-frame.width/frame.height)>.001):
                raise ValueError("Discontinuous clip")
            image = mp.Image(image_format=mp.ImageFormat.SRGB,data=frame.to_ndarray(format="rgb24"))
            start = time.perf_counter()
            result = detector.detect_for_video(image,t)
            timings.append((time.perf_counter()-start)*1000)
            poses = [{"i":[[p.x,p.y,p.z,p.visibility,p.presence] for p in i],
                      "w":[[p.x,p.y,p.z] for p in w]} for i,w in zip(result.pose_landmarks,result.pose_world_landmarks)]
            frames.append(dict(t=t,poses=poses))
    if not frames: raise ValueError("Empty clip")
    return dict(format="kynex-replay-v1",aspect=aspect,frames=frames,sha256=row["sha256"],
                backend="mediapipe-python-cpu-"+mp.__version__,inferenceMs=timings)

if __name__=="__main__":
    manifest, split = sys.argv[1:]
    for row in json.loads(Path(manifest).read_text()):
        if row["split"] != split or split not in ("dev","test"): continue
        data=extract(row,Path("artifacts/web/public/models/pose_landmarker_full.task"))
        with open(row["log"],"x") as out: json.dump(data,out,allow_nan=False)
