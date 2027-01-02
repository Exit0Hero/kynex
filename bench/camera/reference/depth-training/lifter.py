# Learned depth correction behind MediaPipe: body points in, corrected body points out. Causal (past pictures only).
import torch,torch.nn as nn,time,argparse
from common import *
J=[0,11,12,13,14,15,16,23,24,25,26,27,28,29,30,31,32]; OUT=[11,12,13,14,15,16,23,24,25,26,27,28]; MIR={0:0,**{a:a+1 if a%2 else a-1 for a in range(11,33)}}
LAGS=(0,1,2,4,8,14); BONES=[(11,13),(13,15),(12,14),(14,16),(23,25),(25,27),(24,26),(26,28),(11,23),(12,24),(11,12),(23,24)]
dev="cuda" if torch.cuda.is_available() else "cpu"; torch.set_num_threads(int(os.environ.get("TH","12")))
def feats(mi,mw,asp=16/9):
    """per picture: trunk-scaled 3D, picture position and visibility. mi (n,33,4) mw (n,33,3)"""
    mid=(mw[:,23]+mw[:,24])/2; T=np.linalg.norm((mw[:,11]+mw[:,12])/2-mid,axis=-1); T=np.array([np.median(T[max(0,i-40):i+1]) for i in range(len(T))]); w=(mw-mid[:,None])/T[:,None,None]
    xy=mi[:,:,:2]*[asp,1]; m2=(xy[:,23]+xy[:,24])/2; S=np.linalg.norm((xy[:,11]+xy[:,12])/2-m2,axis=-1); S=np.array([np.quantile(S[max(0,i-40):i+1],.8) for i in range(len(S))]); p=(xy-m2[:,None])/S[:,None,None]
    return np.concatenate([w[:,J],p[:,J],mi[:,J,3:4]],-1).astype(np.float32),T.astype(np.float32),w.astype(np.float32)
def stack(x): n=len(x); return np.stack([x[np.maximum(0,np.arange(n)-l)] for l in LAGS],1)
def prep(r):
    x,T,w=feats(r["mi"],r["mw"]); lw=r["lw"]; mid=(lw[:,23]+lw[:,24])/2; L=np.median(np.linalg.norm((lw[:,11]+lw[:,12])/2-mid,axis=-1)); y=((lw-mid[:,None])/L)[:,OUT].astype(np.float32)
    return stack(x),w[:,OUT],y,T
class Net(nn.Module):
    def __init__(s,h=384,d=.1):
        super().__init__(); n=len(J)*6*len(LAGS); s.a=nn.Linear(n,h); s.b=nn.ModuleList([nn.Sequential(nn.Linear(h,h),nn.SiLU(),nn.Dropout(d),nn.Linear(h,h),nn.SiLU(),nn.Dropout(d)) for _ in range(2)]); s.o=nn.Linear(h,len(OUT)*3); nn.init.zeros_(s.o.weight); nn.init.zeros_(s.o.bias)
    def forward(s,x,w):
        h=nn.functional.silu(s.a(x.flatten(1)))
        for b in s.b: h=h+b(h)
        return w+s.o(h).view(-1,len(OUT),3)
oi={j:i for i,j in enumerate(OUT)}; ba=torch.tensor([oi[a] for a,_ in BONES],device=dev); bb=torch.tensor([oi[b] for _,b in BONES],device=dev)
mj=torch.tensor([J.index(MIR[j]) for j in J],device=dev); mo=torch.tensor([oi[MIR[j]] for j in OUT],device=dev)
def loss(p,y):
    u,v=p[:,bb]-p[:,ba],y[:,bb]-y[:,ba]; return (p-y).abs().mean()+ (1-nn.functional.cosine_similarity(u,v,dim=-1)).mean()*1.0
def train(sets,epochs=4,h=384,seed=0,noise=.02):
    torch.manual_seed(seed); X,W,Y=(torch.tensor(np.concatenate([s[i] for s in sets]),device=dev) for i in range(3))
    # every kind of pose counts, not only standing still: weight by how unusual the elbow and knee bend is
    wt=torch.tensor(np.concatenate([s[4] for s in sets]),device=dev); net=Net(h).to(dev); B=1024; steps=epochs*len(X)//B; op=torch.optim.AdamW(net.parameters(),2e-3,weight_decay=.02); sc=torch.optim.lr_scheduler.OneCycleLR(op,2e-3,total_steps=steps)
    for i in range(steps):
        k=torch.multinomial(wt,B,True); x,w,y=X[k],W[k],Y[k]
        f=torch.rand(B,device=dev)<.5; xm=x[:,:,mj].clone(); xm[...,0]*=-1; xm[...,3]*=-1; wm=w[:,mo].clone(); wm[...,0]*=-1; ym=y[:,mo].clone(); ym[...,0]*=-1
        x=torch.where(f[:,None,None,None],xm,x); w=torch.where(f[:,None,None],wm,w); y=torch.where(f[:,None,None],ym,y)
        x=torch.cat([x[...,:5]+noise*torch.randn_like(x[...,:5]),x[...,5:]],-1)
        l=loss(net(x,w),y); op.zero_grad(); l.backward(); op.step(); sc.step()
    return net.eval()
def weights(r):
    a=angles(r["lw"]); e=np.maximum(a["elbow",0],a["elbow",1]); k=np.maximum(a["knee",0],a["knee",1]); b=np.minimum(e//20,7)*8+np.minimum(k//20,7); return b.astype(int)
def addw(recs,sets):
    b=[weights(r) for r in recs]; c=np.bincount(np.concatenate(b),minlength=64); return [(*s,(1/np.sqrt(np.maximum(c[x],50))).astype(np.float32)) for s,x in zip(sets,b)]
@torch.no_grad()
def apply(net,r,s):
    p=torch.cat([net(torch.tensor(s[0][i:i+8192],device=dev),torch.tensor(s[1][i:i+8192],device=dev)) for i in range(0,len(s[0]),8192)]).cpu().numpy(); w=r["mw"].copy(); mid=(w[:,23]+w[:,24])/2; w-=mid[:,None]; w[:,OUT]=p*s[3][:,None,None]; return w
if __name__=="__main__":
    R=allrec(); t0=time.time(); S=addw(R,[prep(r) for r in R]); print("recordings",len(R),"pictures",sum(len(s[0]) for s in S),f"{time.time()-t0:.0f}s"); preds=[None]*len(R)
    for p in DEV:
        net=train([s for r,s in zip(R,S) if r["p"]!=p]); 
        for i,r in enumerate(R):
            if r["p"]==p: preds[i]=apply(net,r,S[i])
    print(f"trained {time.time()-t0:.0f}s"); score(R,[r["mw"] for r in R],name="MediaPipe"); score(R,preds,name="+ learned depth"); np.save("pred_lopo.npy",np.array(preds,dtype=object),allow_pickle=True)
    for p in DEV:
        i=[k for k,r in enumerate(R) if r["p"]==p]; a=score([R[k] for k in i],[R[k]["mw"] for k in i],show=False); b=score([R[k] for k in i],[preds[k] for k in i],show=False); print(p,{k:f"{a[k]['mae']:.0f}>{b[k]['mae']:.0f}" for k in a})
