from common import *
from lifter import OUT
D=np.load("v3-people.npy",allow_pickle=True); R={(r["p"],r["task"],r["cam"]):r for r in allrec()}
K=[("elbow",0),("elbow",1),("knee",0),("knee",1),("hip",0),("hip",1),("arm",0),("arm",1)]; rows=[]; W=[];Q=[]
for p,t,c,o,u in D:
    r=R[p,t,c]; w=r["mw"].copy(); w[:,OUT]=o; W.append(w);Q.append(r); a,b,m=angles(w),angles(r["lw"]),angles(r["mw"])
    for j,(k,s) in enumerate(K):
        if k not in {"Upper":("elbow","arm")}.get(t,("knee","hip")): continue
        e=np.abs(a[k,s]-b[k,s]); em=np.abs(m[k,s]-b[k,s]); mv=np.abs(m[k,s]-a[k,s]); g=np.isfinite(e)&np.isfinite(em); rows+= [(p,k,x,y,z,v) for x,y,z,v in zip(e[g],em[g],u[g,j],mv[g])]
p,k=np.array([r[0] for r in rows]),np.array([r[1] for r in rows]); e,em,u,mv=np.array([r[2:] for r in rows]).T
cv=lambda W,a,b:np.mean([np.std(l)/np.mean(l) for l in (np.linalg.norm(w[:,a]-w[:,b],axis=-1) for w in W)]).round(3)
for n,w in (("MediaPipe",[r["mw"] for r in Q]),("version 3",W),("laboratory",[r["lw"] for r in Q])): print(n,"length spread: forearm",cv(w,13,15),cv(w,14,16),"shin",cv(w,25,27),cv(w,26,28),"thigh",cv(w,23,25),"upper arm",cv(w,11,13))
print("own expected error vs real (version 3):"); 
for lo,hi in ((0,4),(4,6),(6,8),(8,12),(12,18),(18,99)): g=(u>=lo)&(u<hi); print(f"  says {lo}-{hi}: {g.mean():.0%} of pictures, real mean {e[g].mean():.1f}, 90% below {np.quantile(e[g],.9):.0f}")
people=sorted(set(p)); 
for nm,x,er in (("network says unsure -> network error",u,e),("network and MediaPipe disagree -> MediaPipe error",mv,em)):
    print(nm)
    for a in ("elbow","arm","knee","hip"):
        res=[]
        for q in people:   # limit set on the other people only
            tr=(k==a)&(p!=q); te=(k==a)&(p==q)
            if te.sum()<50: continue
            m=x[te]>np.quantile(x[tr],.88); res.append((m.mean(),er[te][m].mean() if m.any() else np.nan,er[te][~m].mean()))
        z=np.array(res); print(f"  {a}: marked {z[:,0].mean():.0%} (max {z[:,0].max():.0%}), error marked {np.nanmean(z[:,1]):.1f} / not marked {z[:,2].mean():.1f}, ratio {np.nanmean(z[:,1])/z[:,2].mean():.1f}, twice as wrong in {(z[:,1]>=2*z[:,2]).sum()} of {len(z)} people")
