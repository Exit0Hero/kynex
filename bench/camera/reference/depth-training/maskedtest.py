from lifter3 import *
# squat and sit-to-stand from marker recordings only, and at test time MediaPipe's own depth is hidden from the network
T=("Squatting","SitToStand"); R,S=load_sets(); F=[DEV[0:3],DEV[3:6],DEV[6:9]]; idx=[i for i,r in enumerate(R) if r["task"] in T]; A={};B={}
for f in F:
    net=train3([s for r,s in zip(R,S) if r["p"] not in f and r["task"] not in T],mocap(f,()),1000)
    for i in idx:
        if R[i]["p"] in f:
            x=S[i][0].copy(); x[...,:3]=0; B[i]=apply3(net,R[i],(x,np.zeros_like(S[i][1]),None,S[i][3]))[0]
score([R[i] for i in idx],[B[i] for i in idx],name="picture only")
