import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gauss,rng} from '../src/stats.ts';
import {sequence} from './fixture.mjs';
import {MovementPattern,legPatterns} from '../../artifacts/web/src/lib/movement-pattern.ts';
const models={current:MovementPattern};
if(process.argv[2])models.baseline=(await import(pathToFileURL(resolve(process.argv[2])).href)).MovementPattern;
const results={};
const random=rng(91);
for(const noisy of [false,true]){
  const row=results[noisy?'perturbed':'clean']={};
  for(const key in models)row[key]={cycles:0,correct:0,silent:0,wrongOrExtra:0,controls:0,falseLabels:0};
  for(const kind of [...legPatterns,'still','small','diagonal','straight-kick'])
    for(const side of [0,1])for(const yaw of [-1.25,0,.8])
      for(const [step,duration,scale] of [[100,1800,.78],[50,2800,1],[33,4400,1.23]]){
        const positive=legPatterns.includes(kind);
        const frames=sequence(kind,side,yaw,step,duration,scale).filter(()=>{
          return !noisy || random()>.04;
        });
        if(noisy)for(const f of frames)for(const p of f.world){
          p.x+=gauss(random)*.004;p.y+=gauss(random)*.004;p.z+=gauss(random)*.008;
        }
        for(const [key,Model] of Object.entries(models)){
          const m=new Model(),out=frames.map(f=>m.update(f)).filter(Boolean),stats=row[key];
          if(!positive){
            stats.controls++;
            stats.falseLabels+=out.length;
            continue;
          }
          stats.cycles++;
          if(!out.length)stats.silent++;
          else if(out.length===1 && out[0].pattern===kind && out[0].side===(side?'right':'left'))stats.correct++;
          else stats.wrongOrExtra++;
        }
      }
}
console.log(JSON.stringify(results,null,2));
