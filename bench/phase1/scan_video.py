"""Local integrity and review triage only. No frames or personal identifiers exported."""
import hashlib, json, subprocess, sys
from pathlib import Path
import numpy as np

def inspect(path):
    with path.open('rb') as fp:
        sha = hashlib.file_digest(fp,'sha256').hexdigest()
    info = json.loads(subprocess.check_output(['ffprobe','-v','error','-select_streams','v:0',
        '-show_entries','stream=codec_name,width,height,avg_frame_rate:format=duration','-of','json',str(path)]))
    stream = info['streams'][0]
    result = dict(stream, sha256=sha, seconds=float(info['format'].get('duration',0)))
    # Decode every frame, retain only small grayscale samples for heuristic review.
    p = subprocess.run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-i',str(path),
        '-map','0:v:0','-filter_threads','1','-vf','fps=3,scale=48:32,format=gray','-f','rawvideo','-'],
        capture_output=True)
    frames = np.frombuffer(p.stdout,dtype=np.uint8).reshape(-1,32,48)
    result['decoded'] = p.returncode == 0 and len(frames)>0
    flags = []
    if len(frames)<9: flags.append('short')
    if len(frames)>1:
        diff = np.abs(np.diff(frames.astype(float),axis=0)).mean(axis=(1,2))
        if diff.max()>max(34,5*np.median(diff)): flags.append('possible_cut')
        if np.percentile(diff,90)<2: flags.append('low_motion')
        if np.mean((frames<8)|(frames>247))>.45: flags.append('possible_graphic_or_extreme_exposure')
    result['review'] = flags
    return result

if __name__=='__main__':
    for filename in sys.argv[1:]:
        try: row = inspect(Path(filename))
        except Exception as exc: row = dict(decoded=False,error=type(exc).__name__)
        print(json.dumps(dict(file=Path(filename).name,**row)),flush=True)
