from common import *
B=[("front",0,30),("half-front",30,60),("side",60,120),("half-back",120,150),("back",150,181)]
# per person: mean error at each position on the SAME moments only (a moment counts when both positions see it); recommend A over B if >=3 deg and >=20% lower in >=2/3 of people
def run(tasks,k,minb=None,near=None):
    R=allrec(tasks=tasks); M={}
    for r in R:
        a,b=angles(r["mw"]),angles(r["lw"]); f=np.abs(r["face"]); key=np.round(r["t"]/50).astype(int)
        for s in(0,1):
            d=np.abs(a[k,s]-b[k,s]); ok=np.isfinite(d)&((b[k,s]>=minb) if minb else True); nr=(r["face"]>0) if s==0 else (r["face"]<0)
            for i,(n,lo,hi) in enumerate(B):
                m=ok&(f>=lo)&(f<hi)
                if i==2 and near: m&=nr
                for t,v in zip(key[m],d[m]): M.setdefault((r["p"],r["task"],t,s),{}).setdefault(i,[]).append(v)
    out=[]
    for i in range(5):
        for j in range(i+1,5):
            P={}
            for (p,*_),v in M.items():
                if i in v and j in v: P.setdefault(p,[]).append((np.mean(v[i]),np.mean(v[j])))
            q={p:np.mean(v,0) for p,v in P.items() if len(v)>=20}
            if len(q)<3: continue
            z=np.array(list(q.values())); w=lambda x,y:((y-x>=3)&(x<=.8*y)).mean()>=2/3
            out.append(f"{B[i][0]} {z[:,0].mean():.0f} v {B[j][0]} {z[:,1].mean():.0f} ({len(q)}p)"+(f" => {B[i][0].upper()}" if w(z[:,0],z[:,1]) else f" => {B[j][0].upper()}" if w(z[:,1],z[:,0]) else ""))
    print("+".join(tasks),k,f"bent>={minb}" if minb else "","near side" if near else "",":"," | ".join(out) or "too few shared moments")
for a in ("knee","hip"):
    run(("Squatting","SitToStand"),a); run(("Squatting","SitToStand"),a,70); run(("Lifting",),a); run(("Lifting",),a,60); run(("Lower",),a)
run(("Upper",),"elbow"); run(("Upper",),"elbow",90); run(("Lifting","SideOverhead"),"elbow"); run(("Lifting","SideOverhead"),"elbow",70)
run(("Upper",),"arm"); run(("Upper",),"arm",70); run(("SideOverhead",),"arm"); run(("SideOverhead",),"arm",70)
