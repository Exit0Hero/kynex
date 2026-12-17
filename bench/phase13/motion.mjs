import {rng,gauss} from '../src/stats.ts';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {DisplaySmoother} from '../../lib/motion-experimental/src/filters.ts';
// Known stationary and sinusoidal joint positions at 1080 pixels per image width.
export function measure(Smoother=DisplaySmoother,seed=413){
  const rows=[];
  for(const fps of [10,15,20,30,60]){
    const row={fps};
    for(const [name,hz] of [['still',0],['slow',.25],['medium',.6],['fast',1.1]]){
      const rand=rng(seed+fps);
      const d=new Smoother();
      let sq=0,n=0;
      for(let i=0;i<=fps*12;i++){
        const t=i*1000/fps;
        const x=.5+.19*Math.sin(2*Math.PI*hz*t/1000);
        const p={x:x+gauss(rand)*.003,y:.5,z:0,visibility:.95};
        const v=d.apply({t,image:[p],world:[p],aspect:1}).image[0].x;
        if(t>=2000){sq+=(v-x)**2;n++;}
      }
      row[name]=Math.round(1080*Math.sqrt(sq/n)*100)/100;
    }
    rows.push(row);
  }
  return rows;
}
if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const model=process.argv[2]?(await import(pathToFileURL(resolve(process.argv[2])).href)).DisplaySmoother:DisplaySmoother;
  console.log(JSON.stringify(measure(model)));
}
