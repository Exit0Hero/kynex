import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const load=p=>import(pathToFileURL(resolve(p)).href);
const {MovementPattern}=await load(process.argv[2]??'artifacts/web/src/lib/movement-pattern.ts');
const {DisplaySmoother}=await load(process.argv[3]??'lib/motion-experimental/src/filters.ts');

export function squat(t,phase,yaw=0,style='clasped',width=.36,bend=90){
  const f=makeFrame(t,{kneeFlex:bend*phase,trunkFwd:bend?24*phase:0});
  const w=f.world;
  for(const i of [0,1]){
    const sign=i?-1:1;
    w[27+i].x=sign*width/2;
    w[25+i].x=sign*(width/4+.05);
    const sh=w[11+i],el=w[13+i],wr=w[15+i];
    const amount=style==='held'?1:phase;
    const angle=amount*1.25;
    el.y=sh.y+.3*Math.cos(angle);el.z=sh.z-.3*Math.sin(angle);
    const fore=style==='clasped'?amount*1.95:angle;
    wr.x=el.x-sign*(style==='clasped'?.18:0)*Math.sin(fore);
    wr.y=el.y+.27*Math.cos(fore);
    wr.z=el.z-Math.sqrt(Math.max(0,.27**2-(wr.x-el.x)**2-(wr.y-el.y)**2));
  }
  const c=Math.cos(yaw),s=Math.sin(yaw);
  w.forEach((p,i)=>{
    [p.x,p.z]=[c*p.x-s*p.z,s*p.x+c*p.z];
    f.image[i]={...p,x:.5+p.x/2.4,y:.55+p.y/2.4};
  });
  return f;
}
export function benchmark(){
  const stats={cycles:0,matched:0,wrongOrExtra:0,controls:0,falseLabels:0,returns:0,staleReturns:0};
  for(const fps of [10,15,20,30,60])for(const yaw of [0,.45,1.4,-1.4])
    for(const style of ['clasped','held','straight']){
      for(const bend of [0,90]){
        const m=new MovementPattern(),out=[];
        for(let i=0;i<=fps*3;i++){
          const f=squat(1000*i/fps,Math.sin(Math.PI*i/(fps*3))**2,yaw,style,.36,bend);
          const event=m.update(f);if(event)out.push(event);
        }
        if(!bend){stats.controls++;stats.falseLabels+=out.length;continue;}
        stats.cycles++;
        if(out.length===1 && out[0].pattern==='squat')stats.matched++;
        else if(out.length)stats.wrongOrExtra++;
      }
    }
  for(const fps of [10,15,20,30,60])for(const bad of [{x:-.15},{x:1.2},{y:-.12},{y:1.1},{visibility:.25}]){
    const d=new DisplaySmoother(),dt=1000/fps;
    d.apply(makeFrame(0));
    const lost=makeFrame(dt);Object.assign(lost.image[15],bad);d.apply(lost);
    const back=makeFrame(dt*2,{abdL:60});
    const p=d.apply(back).image[15];
    stats.returns++;
    if(Math.hypot(p.x-back.image[15].x,p.y-back.image[15].y)>1e-6)stats.staleReturns++;
  }
  return stats;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url)console.log(JSON.stringify(benchmark()));
