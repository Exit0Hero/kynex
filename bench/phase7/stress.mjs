import {generate,PERTURBATIONS} from '../src/synthetic.ts';
import {MovementPattern} from '../../artifacts/web/src/lib/movement-pattern.ts';
for(const exercise of ['squat','shoulder-abduction']){
  for(const [scenario,perturb] of Object.entries(PERTURBATIONS)){
    let full=0,matched=0,other=0,unmatched=0,wrong=0;
    for(const fps of [10,15,20,25,30,60])for(const speed of ['fast','normal','slow']){
      const {frames,labels}=generate({exercise,seed:831,fps,speed,perturb});
      const m=new MovementPattern(),used=new Set();
      full+=labels.reps.filter(r=>r.kind==='full').length;
      for(const f of frames){
        const event=m.update(f);
        if(!event)continue;
        const r=labels.reps.find(r=>r.peakMs>=event.startMs && r.peakMs<=event.endMs);
        if(!r||used.has(r)){unmatched++;continue;}
        used.add(r);
        if(event.pattern!==exercise || (r.side??'both')!==event.side)wrong++;
        else if(r.kind==='full')matched++;
        else other++;
      }
    }
    console.log(JSON.stringify({exercise,scenario,full,matched,other,unmatched,wrong}));
  }
}
