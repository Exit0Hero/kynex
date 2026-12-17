import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EXERCISES} from '../../lib/motion-experimental/src/exercises/index.ts';
import {sequence} from './fixture.mjs';
import {legPatterns,MovementPattern} from '../../artifacts/web/src/lib/movement-pattern.ts';

function detect(frames){
  const tracker=new MovementPattern();
  return frames.map(f=>tracker.update(f)).filter(Boolean);
}
test('new labels correspond to the prescribed exercise catalogue',()=>{
  for(const id of legPatterns)assert.ok(EXERCISES.some(e=>e.id===id));
});
for(const kind of legPatterns){
  test(kind+' across sides, sizes, rates, yaw and pace',()=>{
    for(const side of [0,1])for(const yaw of [-1.25,0,.8])
      for(const [step,duration,scale] of [[100,1800,.78],[50,2800,1],[33,4400,1.23]]){
        const out=detect(sequence(kind,side,yaw,step,duration,scale));
        assert.deepEqual(out.map(e=>[e.pattern,e.side]),[[kind,side?'right':'left']]);
      }
  });
  test(kind+' rejects interrupted and ambiguous cycles',()=>{
    for(const mutate of [f=>{f.suspect=[25]},f=>{f.image[27].visibility=.1},
      f=>{f.reacquired=true},f=>{f.world[23].x=NaN}]){
      const frames=sequence(kind);
      mutate(frames[26]);
      assert.deepEqual(detect(frames),[]);
    }
    const a=sequence(kind),b=sequence(kind,1);
    assert.deepEqual(detect(a.slice(0,26).concat(b.slice(26))),[]);
    assert.deepEqual(detect(a.slice(20)),[]);
  });
}
test('no confident label on small bends, diagonal lifts, straight kicks or stillness',()=>{
  for(const name of ['small','diagonal','straight-kick','still'])assert.deepEqual(detect(sequence(name)),[]);
});
