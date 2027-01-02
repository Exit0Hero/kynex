# the one frozen candidate: every development person, every movement, both kinds of data. Writes the file the app-side code reads.
from lifter3 import *
import json
seed=int(os.environ.get("SEED","0")); R,S=load_sets(); net=train3(S,mocap(),int(os.environ.get("STEPS","6000")),seed=seed); torch.save(net.state_dict(),f"final{seed}.pt")
T=[];D=[]
for n,v in net.state_dict().items(): a=v.cpu().numpy(); s=float(np.abs(a).max())/32767 or 1e-9; T.append(dict(name=n,shape=list(a.shape),scale=s)); D.append(np.round(a/s).astype("<i2").tobytes())
open(f"depth-net{seed}.bin","wb").write(json.dumps(dict(lagsMs=[50*l for l in LAGS],blocks=3,tensors=T)).encode()+b"\n"+b"".join(D)); print("recordings",len(R),"size",os.path.getsize(f"depth-net{seed}.bin"))
