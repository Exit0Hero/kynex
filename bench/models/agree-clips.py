import json,gzip,glob,math,os,statistics as S,sys
J={'sh':(11,12),'el':(13,14),'wr':(15,16),'hip':(23,24),'knee':(25,26),'ank':(27,28)}
def q(v,p): 
    v=sorted(v); return v[min(len(v)-1,int(p*len(v)))] if v else float('nan')
rows=[];agg={m:{k:[] for k in J} for m in ('lightning','thunder')}
tot={m:[0,0] for m in agg}  # frames compared, disagreements>0.25 torso
for p in sorted([p for p in glob.glob('/home/claude/cam/bench/out/models/clips/movenet-lightning-*.json') if 'calf-raises' not in p]):
    cid=os.path.basename(p)[len('movenet-lightning-'):-5]
    pf=json.load(gzip.open(f'/tmp/rt/fa/{cid}.pf.json.gz'))['frames']
    for m in agg:
        fp=f'/home/claude/cam/bench/out/models/clips/movenet-{m}-{cid}.json'
        if not os.path.exists(fp): continue
        mn=json.load(open(fp))['frames']
        for f in pf:
            if len(f)<172: continue
            k=round(f[0]/1000*15)
            if k>=len(mn) or not mn[k]['pts']: continue
            a=f[1]; W=480; H=W/a
            g=lambda i,c:f[2+5*i+c]
            if min(g(11,3),g(12,3),g(23,3),g(24,3))<.5: continue
            sc=((g(11,0)+g(12,0))/2,(g(11,1)+g(12,1))/2); hc=((g(23,0)+g(24,0))/2,(g(23,1)+g(24,1))/2)
            torso=math.hypot((sc[0]-hc[0])*a,sc[1]-hc[1])
            if torso<.05: continue
            raw=mn[k]['pts']; C2M=[0,2,5,7,8,11,12,13,14,15,16,23,24,25,26,27,28]; pts={C2M[c]:raw[c] for c in range(len(raw))}
            for name,ids in J.items():
                for i in ids:
                    if g(i,3)<.5: continue
                    x,y,v=pts.get(i,(float('nan'),0,0))
                    if not(x==x) or v<.3: continue
                    d=math.hypot((x/W-g(i,0))*a,(y/H-g(i,1)))/torso
                    agg[m][name].append(d); tot[m][0]+=1; tot[m][1]+= d>.25
for m in agg:
    print(m,'compared joints',tot[m][0],'disagree>0.25 torso: %.2f%%'%(100*tot[m][1]/max(1,tot[m][0])))
    for k,v in agg[m].items(): print('  ',k,len(v),'med %.3f p95 %.3f'%(S.median(v) if v else 0,q(v,.95)))
