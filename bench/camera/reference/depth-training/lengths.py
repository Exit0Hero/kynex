# Fixed limb lengths after the correction: same directions, running-median length per limb (only past pictures). Angles must not change.
from common import *
from lifter import OUT
CH=[(11,13),(13,15),(12,14),(14,16),(23,25),(25,27),(24,26),(26,28)]
def fix(w):
    o=w.copy(); 
    for a,b in CH:
        v=w[:,b]-w[:,a]; L=np.linalg.norm(v,axis=-1); m=np.array([np.median(L[max(0,i-200):i+1]) for i in range(len(L))]); o[:,b]=o[:,a]+v/np.maximum(L,1e-6)[:,None]*m[:,None]
    return o
if __name__=="__main__":
    D=np.load("v3-people.npy",allow_pickle=True); R={(r["p"],r["task"],r["cam"]):r for r in allrec()}; W=[];F=[]
    for p,t,c,o,u in D: w=R[p,t,c]["mw"].copy(); w[:,OUT]=o; W.append(w); F.append(fix(w))
    cv=lambda W,a,b:np.mean([np.std(l)/np.mean(l) for l in (np.linalg.norm(w[:,a]-w[:,b],axis=-1) for w in W)]).round(3)
    for n,w in (("before",W),("fixed",F)): print(n,"forearm",cv(w,13,15),"shin",cv(w,25,27),"thigh",cv(w,23,25))
    print("largest elbow/knee change",max(np.nanmax(np.abs(angles(a)[k,0]-angles(b)[k,0])) for a,b in zip(W[:40],F[:40]) for k in ("elbow","knee")))
