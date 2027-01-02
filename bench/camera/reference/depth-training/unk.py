import numpy as np
from common import *
from lifter import OUT
R={(r["p"],r["task"],r["cam"]):r for r in allrec()}
def col(f,tasks):
    U={k:[] for k in("knee","hip")};E={k:[] for k in U};M={k:[] for k in U}
    for p,t,c,o,u in np.load(f,allow_pickle=True):
        if t not in tasks: continue
        r=R[p,t,c]
        if len(r["mw"])!=len(o): continue
        w=r["mw"].copy();w[:,OUT]=o;a,b,m=angles(w),angles(r["lw"]),angles(r["mw"])
        for i,k in((2,"knee"),(4,"hip")):
            for s in(0,1): U[k].append(u[:,i+s]);E[k].append(abs(a[k,s]-b[k,s]));M[k].append(abs(a[k,s]-m[k,s]))
    return {k:[np.concatenate(x[k]) for x in(U,E,M)] for k in U}
A=col("v3-people.npy",("Squatting","SitToStand"));B=col("v3-legs.npy",("Squatting","SitToStand"))
for k in A: print(k,"says: trained %.1f, never seen %.1f | real: trained %.1f, never seen %.1f"%(A[k][0].mean(),B[k][0].mean(),np.nanmean(A[k][1]),np.nanmean(B[k][1])))
