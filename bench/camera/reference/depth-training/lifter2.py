# Version 2: real camera pairs + marker recordings filmed by virtual cameras.
from lifter import *
JI=torch.tensor(J); OI=torch.tensor(OUT)
def mocap(skip_people=(),skip_tasks=()):
    X=[];st=[];n=0
    for f in sorted(glob.glob(ROOT+"mocap/*.bin")):
        b=os.path.basename(f)[:-4]; p,t=b[1:].split("-")
        if b[0]=="C" and (p in skip_people or t in skip_tasks): continue
        a=np.fromfile(f,np.float32).reshape(-1,33,3).copy()
        if len(a)<20: continue
        mh=(a[:,23]+a[:,24])/2; ms=(a[:,11]+a[:,12])/2; up=ms-mh; L=a[:,23]-a[:,24]; fw=np.cross(L,up); fw/=np.linalg.norm(fw,axis=-1,keepdims=True)+1e-9; u=up/(np.linalg.norm(up,axis=-1,keepdims=True)+1e-9); toe=(a[:,31]+a[:,32]-a[:,29]-a[:,30]); sg=np.sign((fw*toe).sum(-1).mean()); a[:,0]=ms+.2*u+sg*.12*fw
        X.append(a-np.median(mh,0)*[1,0,1]); st.append(np.stack([np.full(len(a),n),np.arange(len(a))+n],1)); n+=len(a)
    X=np.concatenate(X).astype(np.float32); st=np.concatenate(st); w=weights({"lw":X}); c=np.bincount(w,minlength=64); return torch.tensor(X),torch.tensor(st),torch.tensor(1/np.sqrt(np.maximum(c[w],30)),dtype=torch.float32)
def film(M,B,noise=.02,bias=.03):
    X,st,wt=M; D=X.device; rand=lambda *a:torch.rand(*a,device=D); k=torch.multinomial(wt,B,True); sp=rand(B)*.9+.6; lag=torch.tensor(LAGS,device=D).float()[None]*sp[:,None]; idx=torch.maximum(st[k,1][:,None]-lag.round().long(),st[k,0][:,None]); w=X[idx][:,:,JI.to(D)]; t=X[st[k,1]][:,OI.to(D)]  # B,5,17,3
    ya=rand(B)*2*np.pi; pi=(rand(B)*35-20)*np.pi/180; cy,sy,cp,sp2=ya.cos(),ya.sin(),pi.cos(),pi.sin()
    R=torch.stack([cy,0*cy,sy, sp2*sy,cp,-sp2*cy, -cp*sy,sp2,cp*cy],-1).view(B,3,3); size=(rand(B)*.25+.88)[:,None,None]
    w=torch.einsum("bij,bljk->blik",R,w.transpose(2,3)).transpose(2,3)*size[:,None]; t=torch.einsum("bij,bjk->bik",R,t.transpose(1,2)).transpose(1,2)*size
    mid=(t[:,OUT.index(23)]+t[:,OUT.index(24)])/2; T=((t[:,0]+t[:,1])/2-mid).norm(dim=-1); z=(rand(B)*3+1.8)[:,None,None]; cen=w[:,0:1].mean(2,keepdim=True); q=w-cen; q=torch.cat([q[...,:2]/(1+q[...,2:]/z[:,None]),q[...,2:]],-1)
    p=q[...,:2]; a,b=J.index(23),J.index(24); m2=(p[:,:,a]+p[:,:,b])/2; S=((p[:,:,1]+p[:,:,2])/2-m2).norm(dim=-1).amax(1).clamp_min(.15); S=torch.maximum(S,T*(.75+.25*rand(B)))
    p=(p-m2[:,:,None])/S[:,None,None,None]; p=p+noise*torch.randn_like(p)+bias*torch.randn(B,1,len(J),2,device=D)
    x=torch.cat([torch.zeros_like(w),p,torch.ones(B,len(LAGS),len(J),1,device=D)],-1); y=(t-mid[:,None])/T[:,None,None]; return x,torch.zeros(B,len(OUT),3,device=D),y
def mirror(x,w,y):
    f=torch.rand(len(x),device=x.device)<.5; xm=x[:,:,mj].clone(); xm[...,0]*=-1; xm[...,3]*=-1; wm=w[:,mo].clone(); wm[...,0]*=-1; ym=y[:,mo].clone(); ym[...,0]*=-1
    return torch.where(f[:,None,None,None],xm,x),torch.where(f[:,None,None],wm,w),torch.where(f[:,None,None],ym,y)
def train2(sets,M,steps=1500,h=384,seed=0,drop=.3,noise=.02,B=768):
    torch.manual_seed(seed); X,W,Y,wt=(torch.tensor(np.concatenate([s[i] for s in sets])) for i in (0,1,2,4)); net=Net(h,.05); op=torch.optim.AdamW(net.parameters(),2e-3,weight_decay=.02); sc=torch.optim.lr_scheduler.OneCycleLR(op,3e-3,total_steps=steps)
    for i in range(steps):
        k=torch.multinomial(wt,B,True); x,w,y=X[k].clone(),W[k],Y[k]; x[...,:5]+=noise*torch.randn_like(x[...,:5]); x[...,3:5]+=.02*torch.randn(B,1,len(J),2); g=torch.rand(B)<drop; x[g,:,:,:3]=0; w=torch.where(g[:,None,None],torch.zeros_like(w),w); a=film(M,B)
        x,w,y=mirror(torch.cat([x,a[0]]),torch.cat([w,a[1]]),torch.cat([y,a[2]])); l=loss(net(x,w),y); op.zero_grad(); l.backward(); nn.utils.clip_grad_norm_(net.parameters(),1.); op.step(); sc.step()
    return net.eval()
if __name__=="__main__":
    job=sys.argv[1]; R=allrec(tasks=MAIN); S=addw(R,[prep(r) for r in R]); F=[DEV[0:3],DEV[3:6],DEV[6:9]]; steps=int(os.environ.get("STEPS","1500"))
    out={"people":(),"upper":("Upper",),"legs":("Squatting","SitToStand"),"lower":("Lower",)}[job]; idx=[i for i,r in enumerate(R) if not out or r["task"] in out]; P={}; t0=time.time()
    for f in F:
        net=train2([s for r,s in zip(R,S) if r["p"] not in f and r["task"] not in out],mocap(f,out),steps)
        for i in idx:
            if R[i]["p"] in f: P[i]=apply(net,R[i],S[i])
    print("== scored on people never seen",f"and exercise never seen {out}" if out else "",f"{time.time()-t0:.0f}s"); score([R[i] for i in idx],[P[i] for i in idx],name="version 2")
