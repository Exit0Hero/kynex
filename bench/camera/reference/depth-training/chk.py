from common import *
MAP={5:11,6:12,7:13,8:14,9:15,10:16,11:23,12:24,13:25,14:26,15:27,16:28}
def hand(w): L=w[:,23]-w[:,24]; up=w[:,11]-w[:,23]; t=w[:,31]-w[:,29]; return np.sign((np.cross(L,up)*t).sum(-1)).mean()
R=allrec(tasks=MAIN); print("handed real lab",np.mean([hand(r["lw"]) for r in R]).round(2),"MP",np.mean([hand(r["mw"]) for r in R]).round(2)); 
for f in ("C1012-Upper","US01-KneeRaiseR3"): print(f,hand(np.fromfile(ROOT+f"mocap/{f}.bin",np.float32).reshape(-1,33,3)).round(2))
def sub(r):
    a=np.load(f"rtmw/{r['p']}-{r['task']}-{r['cam']}.npy"); i=a[:,0].astype(int); k=a[:,1:].reshape(len(a),23,4); return i,k
def rt(r,scale):
    i,k=sub(r); m=(k[:,11]+k[:,12])/2; t=(k[:,5]+k[:,6])/2-m; z=t[:,2]
    if scale=="lab": s=np.median(np.linalg.norm(t[:,:2],axis=-1)/np.maximum(np.linalg.norm(((r["lw"][i][:,11]+r["lw"][i][:,12]-r["lw"][i][:,23]-r["lw"][i][:,24])/2)[:,:2],axis=-1),.1))
    else: s=np.quantile(np.linalg.norm(t[:,:2],axis=-1)/np.sqrt(np.maximum(.5**2-z**2,.04)),.5)
    w=r["mw"][i].copy()*0
    for a,b in MAP.items(): w[:,b,:2]=(k[:,a,:2]-m[:,:2])/s; w[:,b,2]=k[:,a,2]-m[:,2]
    return w
def cut(r,i): q=dict(r); [q.__setitem__(n,r[n][i]) for n in ("mi","mw","li","lw","t")]; return q
RR=[cut(r,sub(r)[0]) for r in R]
score(RR,[r["mw"] for r in RR],name="MediaPipe"); score(RR,[rt(r,"own") for r in R],name="RTMW3D-x"); score(RR,[rt(r,"lab") for r in R],name="RTMW3D-x, true size")
# 2D accuracy, share of trunk, and bone steadiness
def e2(P): return np.mean([np.median(np.linalg.norm((p-r["li"][:,list(MAP.values())])*[16/9,1],axis=-1)/np.linalg.norm(((r["li"][:,11]+r["li"][:,12]-r["li"][:,23]-r["li"][:,24])/2)*[16/9,1],axis=-1)[:,None],axis=0) for p,r in zip(P,RR)],0)
print("2D error, share of trunk: MP",e2([r["mi"][:,list(MAP.values()),:2] for r in RR]).round(3),"RTMW",e2([sub(r)[1][:,list(MAP),:2]/[1280,720] for r in R]).round(3))
cv=lambda W,a,b:np.mean([np.std(l)/np.mean(l) for l in (np.linalg.norm(w[:,a]-w[:,b],axis=-1) for w in W)]).round(3)
for n,W in (("MP",[r["mw"] for r in RR]),("RTMW",[rt(r,"own") for r in R])): print(n,"spread forearm",cv(W,13,15),"shin",cv(W,25,27),"thigh",cv(W,23,25))
