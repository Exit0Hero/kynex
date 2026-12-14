import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PoseIntegrity} from './pose-integrity.ts';
function frame(t:number){
 const image=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:.9,presence:.9}));
 for(const [i,x,y] of [[11,.4,.2],[12,.6,.2],[13,.4,.35],[14,.6,.35],[15,.4,.5],[16,.6,.5],[23,.4,.55],[24,.6,.55],[25,.4,.72],[26,.6,.72],[27,.4,.9],[28,.6,.9]] as const)image[i]={x,y,z:0,visibility:.9,presence:.9};
 return {t,aspect:4/3,image,world:image.map(p=>({...p}))};
}
function warm(){const g=new PoseIntegrity();for(let i=0;i<8;i++)g.apply(frame(i*33));return g;}
test('normal pose is returned without allocations or coordinate edits',()=>{const g=warm(),f=frame(264);assert.equal(g.apply(f),f)});
test('isolated wrist spike is withheld, unaffected joints preserved, no invention',()=>{const g=warm(),f=frame(264);f.image[15]!.x=.95;f.world[15]!.x=.95;const before=structuredClone(f),r=g.apply(f);assert.equal(r.image[15]!.visibility,0);assert.equal(r.world[15]!.visibility,0);assert.equal(r.image[15]!.x,.95);assert.equal(r.image[16],f.image[16]);assert.deepEqual(f,before)});
test('large depth-only spike is withheld',()=>{const g=warm(),f=frame(264);f.world[15]!.z=1;assert.equal(g.apply(f).world[15]!.visibility,0)});
test('rapid physically consistent wrist rotation is preserved',()=>{const g=warm(),f=frame(264);f.image[15]!.y=.2;f.world[15]!.y=.2;assert.equal(g.apply(f),f)});
test('whole body translation does not trigger a limb spike',()=>{const g=warm(),f=frame(264);f.image.forEach(p=>p.x+=.2);f.world.forEach(p=>p.x+=.2);assert.equal(g.apply(f),f)});
test('spike does not train baseline and subsequent normal observation recovers',()=>{const g=warm(),f=frame(264);f.image[15]!.x=.95;f.world[15]!.x=.95;assert.equal(g.apply(f).image[15]!.visibility,0);const normal=frame(297);assert.equal(g.apply(normal),normal)});
test('long gap and geometry change discard previous calibration',()=>{const g=warm(),f=frame(1000);f.image[15]!.x=.95;f.world[15]!.x=.95;assert.equal(g.apply(f),f);const b=frame(1033);b.aspect=1;assert.equal(g.apply(b),b)});
