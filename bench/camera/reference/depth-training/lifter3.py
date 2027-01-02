# Version 3: as 2, plus joint-angle loss, its own expected error per angle, and more real movements (side views).
from lifter2 import *
TR=[(11,13,15),(12,14,16),(23,25,27),(24,26,28),(11,23,25),(12,24,26)]; ia,ib,ic=(torch.tensor([oi[t[k]] for t in TR],device=dev) for k in range(3))
def ang(p):
    def an(u,v): c=nn.functional.cosine_similarity(u,v,dim=-1).clamp(-.9995,.9995); return torch.rad2deg(torch.acos(c))
    a=180-an(p[:,ia]-p[:,ib],p[:,ic]-p[:,ib]); ms=(p[:,oi[11]]+p[:,oi[12]])/2; d=((p[:,oi[23]]+p[:,oi[24]])/2-ms)[:,None]; arm=an(p[:,[oi[13],oi[14]]]-p[:,[oi[11],oi[12]]],d.expand(-1,2,-1)); return torch.cat([a,arm],1) # elbowL,R kneeL,R hipL,R armL,R
class Net3(nn.Module):
    def __init__(s,h=512,d=.05,blocks=3):
        super().__init__(); n=len(J)*6*len(LAGS); s.a=nn.Linear(n,h); s.n=nn.LayerNorm(h); s.b=nn.ModuleList([nn.Sequential(nn.LayerNorm(h),nn.Linear(h,h),nn.SiLU(),nn.Dropout(d),nn.Linear(h,h)) for _ in range(blocks)]); s.o=nn.Linear(h,len(OUT)*3); s.u=nn.Linear(h,8); nn.init.zeros_(s.o.weight); nn.init.zeros_(s.o.bias); nn.init.zeros_(s.u.weight); nn.init.constant_(s.u.bias,2.3)
    def forward(s,x,w):
        h=nn.functional.silu(s.n(s.a(x.flatten(1))))
        for b in s.b: h=h+b(h)
        return w+s.o(h).view(-1,len(OUT),3),s.u(h)
def load_sets(tasks=None):
    R=allrec(tasks=tasks); return R,addw(R,[prep(r) for r in R])
def train3(sets,M,steps=2500,h=512,seed=0,drop=.3,noise=.02,B=768,lr=2e-3,mix=.5):
    torch.manual_seed(seed); X,W,Y,wt=(torch.tensor(np.concatenate([s[i] for s in sets]),device=dev) for i in (0,1,2,4)); net=Net3(h).to(dev); M=tuple(m.to(dev) for m in M); op=torch.optim.AdamW(net.parameters(),lr,weight_decay=.03); sc=torch.optim.lr_scheduler.OneCycleLR(op,lr,total_steps=steps); Br=int(2*B*(1-mix))
    for i in range(steps):
        k=torch.multinomial(wt,Br,True); x,w,y=X[k].clone(),W[k],Y[k]; x[...,:5]+=noise*torch.randn_like(x[...,:5]); x[...,3:5]+=.02*torch.randn(Br,1,len(J),2,device=dev); g=torch.rand(Br,device=dev)<drop; x[g,:,:,:3]=0; w=torch.where(g[:,None,None],torch.zeros_like(w),w); a=film(M,2*B-Br)
        x,w,y=mirror(torch.cat([x,a[0]]),torch.cat([w,a[1]]),torch.cat([y,a[2]])); p,u=net(x,w); e=(ang(p)-ang(y)).abs(); l=loss(p,y)+e.mean()/60+.05*((e.detach()*torch.exp(-u)+u).mean()); op.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(net.parameters(),1.); op.step(); sc.step()
    return net.eval()
@torch.no_grad()
def apply3(net,r,s):
    p,u=zip(*[net(torch.tensor(s[0][i:i+8192],device=dev),torch.tensor(s[1][i:i+8192],device=dev)) for i in range(0,len(s[0]),8192)]); p=torch.cat(p).cpu().numpy(); u=torch.cat(u).exp().cpu().numpy(); w=r["mw"].copy(); mid=(w[:,23]+w[:,24])/2; w-=mid[:,None]; w[:,OUT]=p*s[3][:,None,None]; return w,u
if __name__=="__main__":
    job=sys.argv[1]; R,S=load_sets(); F=[DEV[0:3],DEV[3:6],DEV[6:9]]; steps=int(os.environ.get("STEPS","2500"))
    out={"people":(),"upper":("Upper",),"legs":("Squatting","SitToStand"),"lower":("Lower",),"legs-markers":("Squatting","SitToStand"),"upper-markers":("Upper",)}[job]; mskip=() if job.endswith("markers") else out; idx=[i for i,r in enumerate(R) if (r["task"] in MAIN if not out else r["task"] in out)]; P={}; t0=time.time(); print("real recordings",len(R),"device",dev)
    for f in F:
        net=train3([s for r,s in zip(R,S) if r["p"] not in f and r["task"] not in out],mocap(f,mskip),steps)
        for i in idx:
            if R[i]["p"] in f: P[i]=apply3(net,R[i],S[i])
    print("== people never seen",f"and exercise never seen {out}" if out else "",f"{time.time()-t0:.0f}s"); score([R[i] for i in idx],[R[i]["mw"] for i in idx],name="MediaPipe"); score([R[i] for i in idx],[P[i][0] for i in idx],name="version 3"); np.save(f"v3-{job}.npy",np.array([(R[i]["p"],R[i]["task"],R[i]["cam"],P[i][0][:,OUT],P[i][1]) for i in idx],dtype=object),allow_pickle=True)
