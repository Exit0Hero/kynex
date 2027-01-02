import numpy as np,glob,os,sys
DEV="1012 1508 1847 2198 3361 4216 4509 4665 4801".split(); ROOT=os.environ.get("KYNEX_LAB","..")+"/research-env/"
NC=3+33*4+33*3+33*2+33*3
def load(f):
    a=np.fromfile(f,np.float32).reshape(-1,NC); i=3; o={"t":a[:,0],"k":a[:,1].astype(int),"face":a[:,2]}
    for n,d in (("mi",4),("mw",3),("li",2),("lw",3)): o[n]=a[:,i:i+33*d].reshape(-1,33,d); i+=33*d
    p,t,c=os.path.basename(f)[:-4].split("-"); o.update(p=p,task=t,cam=int(c)); return o
def allrec(people=DEV,tasks=None): return [r for r in map(load,sorted(glob.glob(ROOT+"pairs/*.bin"))) if r["p"] in people and (tasks is None or r["task"] in tasks) and len(r["t"])>50]
def A(u,v): return np.degrees(np.arccos(np.clip((u*v).sum(-1)/np.maximum(np.linalg.norm(u,axis=-1)*np.linalg.norm(v,axis=-1),1e-9),-1,1)))
def angles(w):
    o={}
    for s in (0,1):
        S,E,W,H,K,F=(w[:,j+s] for j in (11,13,15,23,25,27)); mh=(w[:,23]+w[:,24])/2; ms=(w[:,11]+w[:,12])/2
        o["elbow",s]=180-A(S-E,W-E); o["knee",s]=180-A(H-K,F-K); o["hip",s]=180-A(S-H,K-H); o["arm",s]=A(E-S,mh-ms)
    return o
TASKS={"elbow":("Upper","SideOverhead","Lifting"),"arm":("Upper","SideOverhead"),"knee":("Squatting","SitToStand","Lower","Lifting","CircularWalking"),"hip":("Squatting","SitToStand","Lower","Lifting")}
MAIN=("Upper","Squatting","SitToStand","Lower")
def score(recs,preds,tasks=MAIN,show=True,name=""):
    """preds: list of (n,33,3) body points. Returns table angle -> stats"""
    E={}; 
    for r,w in zip(recs,preds):
        if r["task"] not in tasks: continue
        a,b=angles(w),angles(r["lw"])
        for (k,s) in a:
            if r["task"] in TASKS[k]: 
                d=a[k,s]-b[k,s]; ok=np.isfinite(d); d,t=d[ok],b[k,s][ok]; E.setdefault(k,[]).append((r["p"],r["cam"],d,t,d[t>=np.quantile(t,.9)]))
    out={}
    for k,l in E.items():
        d=np.concatenate([x[2] for x in l]); t=np.concatenate([x[3] for x in l]); top=np.mean([x[4].mean() for x in l]); o=dict(mae=np.abs(d).mean(),rms=np.sqrt((d**2).mean()),bias=d.mean(),p95=np.quantile(np.abs(d),.95),top=top,topabs=np.mean([np.abs(x[4]).mean() for x in l]))
        o["cams"]={c:np.abs(np.concatenate([x[2] for x in l if x[1]==c])).mean() for c in sorted({x[1] for x in l})}
        if k=="elbow": m=t>90; o["bent"]=np.abs(d[m]).mean()
        out[k]=o
        if show: print(f"{name:26s}{k:6s} mae {o['mae']:5.1f} rms {o['rms']:5.1f} bias {o['bias']:+6.1f} p95 {o['p95']:4.0f} top {o['top']:+6.1f} (abs {o['topabs']:.1f})"+(f" bent>90 {o['bent']:.1f}" if k=="elbow" else "")+"  cams "+" ".join(f"{c}:{v:.1f}" for c,v in o["cams"].items()))
    if show: print(f"{name:26s}MEAN of angles {np.mean([o['mae'] for o in out.values()]):.1f}")
    return out
