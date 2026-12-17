import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const {SubjectContinuity}=await import(pathToFileURL(resolve(process.env.KYNEX_SELECTOR ??
  'artifacts/web/src/lib/subject-continuity.ts')).href);

function pose(t,x=.5,size=1,side=false) {
  const image=Array.from({length:33},()=>({x,y:.5,z:0,visibility:.95}));
  for(const i of [11,12,23,24]){
    image[i].x+=i%2?-.05:.05;
    image[i].y+=i<20?-.15:.15;
    if(side && !(i%2))image[i].visibility=0;
  }
  return {image,t,aspect:4/3,world:image.map(p=>({...p,x:p.x*size,y:p.y*size}))};
}

for(const step of [17,33,50,67,100])for(const side of [false,true]){
  const label=step+'ms '+(side?'side':'front');
  function warm(){
    const g=new SubjectContinuity({multiple:'continuity'});
    for(let i=-19;i<=0;i++)assert.ok(g.select([pose(3000+i*step,.5,1,side)]));
    return g;
  }
  test('clean return at new position '+label,()=>{
    const g=warm();
    const end=Math.ceil(1000/step);
    for(let i=0;i<=end;i++){
      const p=pose(3100+i*step,.83,1,side);
      assert.equal(g.select([p]),i===end?p:null);
    }
    assert.ok(g.needsReadiness);
  });
  test('last recovery sample contradicts the profile '+label,()=>{
    const g=warm();
    g.select([]);g.select([]);
    for(let i=3;i<=5;i++)assert.equal(!!g.select([pose(3000+i*step,.5,i===5?1.8:1,side)]),false);
    const good=pose(3000+6*step,.5,1,side);
    assert.equal(g.select([good]),good);
    assert.ok(g.needsReadiness);
  });
  test('old batch cannot reacquire away from lock '+label,()=>{
    const g=warm();
    for(let t=100;t<2800;t+=step)assert.equal(!!g.select([pose(t,.83,1,side)]),false);
  });
  test('mismatch history cannot delay a valid return beyond a fresh observation window '+label,()=>{
    const g=warm();
    for(let t=3100;t<8100;t+=step)assert.equal(!!g.select([pose(t,.83,1.8,side)]),false);
    let returned=false;
    for(let i=0;i<=Math.ceil(1000/step);i++){
      const p=pose(8100+i*step,.83,1,side);
      if(g.select([p])){returned=true;assert.ok(g.needsReadiness);break;}
    }
    assert.ok(returned);
  });
  test('distant switch on final observation '+label,()=>{
    const g=warm();
    const end=Math.ceil(1000/step);
    for(let i=0;i<=end;i++)assert.equal(!!g.select([pose(3100+i*step,.83,i===end?1.8:1,side)]),false);
  });
}
