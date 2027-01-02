# RTMW3D-x (Apache 2.0 code and weights file; training data includes sets with non-commercial terms) on the same pictures. rtmw.py k n stride
import cv2,onnxruntime as ort,time
from common import *
k,n,st=map(int,sys.argv[1:4]); so=ort.SessionOptions(); s=ort.InferenceSession("../models/rtmw3d/rtmw3d-x.onnx",so,providers=[("DmlExecutionProvider",{"device_id":int(os.environ.get("GPU","0"))})]); nm=s.get_inputs()[0].name
if k==0: print([(i.name,i.shape) for i in s.get_inputs()],[(o.name,o.shape) for o in s.get_outputs()],s.get_providers(),flush=True)
M,SD=np.array([123.675,116.28,103.53],np.float32),np.array([58.395,57.12,57.375],np.float32); V=os.environ.get("KYNEX_LAB","..")+"/data/ref-comfi/"; os.makedirs("rtmw",exist_ok=True); ms=[]
for f in sorted(glob.glob(ROOT+"pairs/*.bin"))[k::n]:
    r=load(f); o=f"rtmw/{os.path.basename(f)[:-4]}.npy"
    if os.path.exists(o): continue
    v=glob.glob(f"{V}videos?/{r['p']}/{r['task']}/camera_{r['cam']}.mp4")[0]; c=cv2.VideoCapture(v); pick={int(round(t/25)):i for i,t in list(enumerate(r["t"]))[::st]}; res=[]; j=-1; last=max(pick)
    while j<last:
        if not c.grab(): break
        j+=1
        if j not in pick: continue
        _,im=c.retrieve(); H,W=im.shape[:2]; i=pick[j]; p=r["mi"][i,:,:2]*[W,H]; a,b=p.min(0),p.max(0); q=(a+b)/2; h=max((b-a)[1],(b-a)[0]*4/3)*1.3; w=h*.75; A_=np.array([[288/w,0,144-q[0]*288/w],[0,384/h,192-q[1]*384/h]],np.float32)
        x=cv2.cvtColor(cv2.warpAffine(im,A_,(288,384)),cv2.COLOR_BGR2RGB).astype(np.float32); x=((x-M)/SD).transpose(2,0,1)[None]; t0=time.perf_counter(); X,Y,Z=s.run(None,{nm:x}); ms.append((time.perf_counter()-t0)*1e3)
        kp=np.stack([X[0].argmax(-1)/2*w/288+q[0]-w/2,Y[0].argmax(-1)/2*h/384+q[1]-h/2,(Z[0].argmax(-1)/2/(Z.shape[-1]/4)-1)*2.1744869,np.minimum(X[0].max(-1),Y[0].max(-1))],-1)[:23]; res.append(np.concatenate([[i],kp.ravel()]))
    np.save(o,np.array(res,np.float32)); print(os.path.basename(o),len(res),f"{np.median(ms):.0f} ms",flush=True)
