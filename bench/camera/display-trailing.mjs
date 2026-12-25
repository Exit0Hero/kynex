// Synthetic 15-minute runs at 15 Hz on a 960 x 720 preview. RMS uses known clean motion.
import { DisplaySmoother } from "../../lib/motion-experimental/src/filters.ts";
import { limitDisplayTrail } from "../../artifacts/web/src/lib/display-trailing.ts";
for(const hz of [0,.25,1.1]){
  const s=new DisplaySmoother();let n=0,old=0,next=0,po=0,pn=0,active=0;
  for(let i=0;i<13500;i++){
    const t=i*1000/15,truth=.5+.32*Math.sin(2*Math.PI*hz*t/1000);
    const p={x:truth+.002*Math.cos(i),y:.5,z:0,visibility:.95,presence:1};
    const f={t,aspect:4/3,world:[],image:Array(33).fill(p)};
    const a=s.apply(f),b=limitDisplayTrail(a,f,f);
    if(b!==a)active++;
    const x=a.image[15].x,y=b.image[15].x;
    old+=(x-truth)**2;next+=(y-truth)**2;n++;po=Math.max(po,Math.abs(x-p.x));pn=Math.max(pn,Math.abs(y-p.x));
  }
  console.log({hz,active,frames:n,beforeRmsPx:960*Math.sqrt(old/n),afterRmsPx:960*Math.sqrt(next/n),beforeMaxTrailPx:960*po,afterMaxTrailPx:960*pn});
}
