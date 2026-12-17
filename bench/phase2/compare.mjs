import { generate, PERTURBATIONS } from '../src/synthetic.ts';
import { runPipeline } from '../src/pipeline.ts';
import { aggregate, scoreSequence } from '../src/score.ts';
import { PoseSmoother } from '../../lib/motion-experimental/src/filters.ts';
const [mode='both',seed='101',count='2',speed='all']=process.argv.slice(2);
if (!['baseline','both','onset','adaptive'].includes(mode)) throw Error('Invalid mode');
const scores=[];
for (const exercise of ['squat','shoulder-abduction'])
 for (const perturb of Object.values(PERTURBATIONS))
  for (const pace of speed==='all'?['slow','normal','fast']:[speed])
   for (const fps of [10,15,20,25,30,60])
    for(let i=0;i<Number(count);i++){
      const {frames,labels}=generate({exercise,perturb,speed:pace,fps,seed:Number(seed)+i});
      const out=runPipeline(exercise,frames,{engine:'experimental',
        filter:new PoseSmoother({adaptiveMeasurement:mode==='both'||mode==='adaptive'}),
        trackerOptions:{squatOnset:mode==='both'||mode==='onset'}});
      scores.push(scoreSequence(out,labels));
    }
console.log(JSON.stringify({mode,seed,count,speed,...aggregate(scores)}));
