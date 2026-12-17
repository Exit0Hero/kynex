import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {generate} from '../src/synthetic.ts';
import {validate,replay} from './replay.mjs';

const a={sha256:'a'.repeat(64),subject:'S1',sourceGroup:'A',split:'dev',permission:'approved',
  permissionRef:'test fixture',reviewedLiveAction:true,exercise:'squat'};
const b={...a,sha256:'b'.repeat(64),subject:'S2',sourceGroup:'B',split:'test'};
const {frames}=generate({exercise:'squat',fps:15,speed:'normal',seed:101});
const log={sha256:a.sha256,format:'kynex-replay-v1',aspect:frames[0].aspect,
  frames:frames.map(f=>({t:f.t-frames[0].t,poses:[{i:f.image.map(p=>[p.x,p.y,p.z,p.visibility??1]),w:f.world.map(p=>[p.x,p.y,p.z])}]}))};
test('separate people, sources and exact files across splits',()=>{
  validate([a,b]);
  for(const key of ['sha256','subject','sourceGroup']) assert.throws(()=>validate([a,{...b,[key]:a[key]}]));
  assert.throws(()=>validate([{...a,permission:'unknown'}]));
  assert.throws(()=>replay({...a,split:'quarantine'},log));
});
test('provisional predictions are unscored and both engines run',()=>{
  const out=replay({...a,labels:{source:'automated'},verified:true,reviewer:'X'},log);
  for(const x of Object.values(out.results)){assert.equal(x.score,null);assert.ok(x.predictions.length>0)}
  assert.equal(out.poseFraction,1);
});
test('verified annotation schema and independent peak reference required',()=>{
  const labels={exercise:'squat',source:'human-annotator',stationary:[],reps:[
    {startMs:1,peakMs:100,endMs:200,kind:'full',side:null}]};
  const row={...a,verified:true,reviewer:'test',labels};
  assert.equal(replay(row,log).results.original.score.labelled,1);
  labels.reps[0].peakValue=90;
  assert.throws(()=>replay(row,log),/angle/);
  assert.throws(()=>replay(row,{...log,sha256:b.sha256}),/Unmatched/);
});
test('invalid times, ambiguous poses and bad coordinates stop replay',()=>{
  for(const f of [{t:1,poses:[]},{t:0,poses:[{},{}]},{t:0,poses:[{i:[],w:[]}]}])
    assert.throws(()=>replay(a,{...log,frames:[f]}));
});
test('diagnostics CLI selects the recorded engine and rejects unknown engines',()=>{
  const dir=mkdtempSync(join(tmpdir(),'kynex-'));
  const file=join(dir,'diag.json'), name='test-'+process.pid;
  const run=(engine)=>{
    writeFileSync(file,JSON.stringify({engine,ua:'fixture',events:[],frames:[{start:0,drawn:1,inferMs:1,
      pose:true,pf:[0,1,...Array(297).fill(.5)]}]}));
    execFileSync(process.execPath,['bench/run-recording.ts','--exercise','squat','--diag',file,'--name',name],{stdio:'pipe'});
    return JSON.parse(readFileSync('bench/out/'+name+'.json','utf8')).meta;
  };
  try {
    for(const engine of ['original','experimental']) assert.ok(run(engine).pipeline.includes('replay: '+engine+' '));
    assert.throws(()=>run('unknown'));
  } finally {
    rmSync(dir,{recursive:true,force:true});
    for(const ext of ['json','md']) rmSync('bench/out/'+name+'.'+ext,{force:true});
  }
});
