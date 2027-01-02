import json
from lifter3 import *
n=Net3(512); n.load_state_dict(torch.load("final0.pt",map_location="cpu")); n.eval(); O=json.load(open("ts-out.json"))
for key,v in O.items():
    p,t,c=key.split("-"); r=load(ROOT+f"pairs/{key}.bin"); w,u=apply3(n,r,prep(r)); a=angles(w); d={k:[] for k in("elbow","knee","hip","arm")}; T={round(x["t"]):x["e"] for x in v if x}
    for i,tt in enumerate(r["t"]):
        e=T.get(round(float(tt)))
        if e and i>45:
            for k in d: d[k]+= [abs(e[k][s]-a[k,s][i]) for s in(0,1)]
    print(key,{k:(round(float(np.median(x)),2),round(float(np.quantile(x,.99)),1)) for k,x in d.items()})
