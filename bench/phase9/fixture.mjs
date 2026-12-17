import {makeFrame} from '../../lib/motion-experimental/test/synthetic.ts';
export function sequence(kind,side=0,yaw=0,step=50,duration=2600,scale=1){
  const frames=[];
  const c=Math.cos(yaw),s=Math.sin(yaw);
  for(let t=0;t<=duration+300;t+=step){
    const f=makeFrame(t);
    const v=Math.sin(Math.PI*Math.min(1,t/duration))**2;
    const deg=v*Math.PI/180;
    for(let i=0;i<2;i++){
      let upper=0,lower=0,plane=0;
      if(kind==='forward-lunge'){
        upper=i===side?70:10;lower=i===side?-10:-70;
      }else if(i===side){
        if(kind==='hip-abduction'){upper=lower=37;plane=Math.PI/2;}
        if(kind==='hip-extension')upper=lower=-32;
        if(kind==='hamstring-curl')lower=-85;
        if(kind==='marching')upper=74;
        if(kind==='straight-kick')upper=lower=55;
        if(kind==='diagonal'){upper=lower=-42;plane=Math.PI/4;}
        if(kind==='small')lower=-24;
      }
      for(const [j,a] of [[25+i,upper],[27+i,lower]]){
        const base=f.world[j-2],p=f.world[j];
        p.x=base.x+(i?-1:1)*.45*Math.sin(a*deg)*Math.sin(plane);
        p.y=base.y+.45*Math.cos(a*deg);
        p.z=base.z-.45*Math.sin(a*deg)*Math.cos(plane);
      }
    }
    const drop=.9-Math.max(f.world[27].y,f.world[28].y);
    f.world.forEach((p,j)=>{
      [p.x,p.z]=[p.x*c-p.z*s,p.x*s+p.z*c];
      p.y+=drop;
      f.image[j]={...p,x:.5+p.x/2.4,y:.55+p.y/2.4};
      for(const k of ['x','y','z'])p[k]*=scale;
    });
    frames.push(f);
  }
  return frames;
}
