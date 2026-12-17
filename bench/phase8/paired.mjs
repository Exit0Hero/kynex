// Optional argument is the Phase 7 movement-pattern.ts path.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {generate,PERTURBATIONS} from '../src/synthetic.ts';
import {MovementPattern} from '../../artifacts/web/src/lib/movement-pattern.ts';
import assert from 'node:assert/strict';
const models={current:MovementPattern};
if(process.argv[2])models.baseline=(await import(pathToFileURL(resolve(process.argv[2])).href)).MovementPattern;
const results={};
for(const durationMs of [300,500,750]){
  const row=results[durationMs]={};
  for(const name of Object.keys(models))row[name]={full:0,matched:0,other:0,wrong:0,unmatched:0,bridged:0};
  const perturb={...PERTURBATIONS.combined,occlusion:{...PERTURBATIONS.combined.occlusion,durationMs}};
  for(const seed of [4419,7821])for(const exercise of ['squat','shoulder-abduction'])
    for(const fps of [12,24,30])for(const speed of ['slow','normal','fast']){
      const {frames,labels}=generate({exercise,seed,fps,speed,perturb});
      for(const [name,Model] of Object.entries(models)){
        const m=new Model(),used=new Set(),stats=row[name];
        stats.full+=labels.reps.filter(r=>r.kind==='full').length;
        for(const f of frames){
          const event=m.update(f);
          if(!event)continue;
          if(event.visibilityGapMs){
            stats.bridged++;
            assert.ok(event.visibilityGapMs<=600);
            for(const key of ['degrees','outboundMs','returnMs'])assert.equal(event[key],null);
          }
          const peaks=labels.reps.filter(r=>r.peakMs>=event.startMs && r.peakMs<=event.endMs);
          if(peaks.length!==1||used.has(peaks[0])){stats.unmatched++;continue;}
          const r=peaks[0];
          used.add(r);
          if(event.pattern!==exercise || (r.side??'both')!==event.side)stats.wrong++;
          else if(r.kind==='full')stats.matched++;
          else stats.other++;
        }
      }
    }
}
console.log(JSON.stringify(results,null,2));
