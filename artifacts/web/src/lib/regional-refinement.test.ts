import test from 'node:test';
import assert from 'node:assert/strict';
import {associate,contextCrop,currentRefinement,refinedAngle,regionOf} from './regional-refinement.ts';
import type {Frame,Point,Crop} from './regional-core.ts';
const p=(x:number,y:number):Point=>({x,y,z:0,visibility:.99,presence:.99});
function frame():Frame{const image=Array.from({length:33},()=>p(.5,.5));
  for(const [id,x,y] of [[0,.5,.18],[7,.46,.18],[8,.54,.18],[11,.42,.31],[12,.58,.31],[13,.37,.44],[14,.63,.44],[15,.33,.56],[16,.67,.56],[23,.45,.57],[24,.55,.57],[25,.45,.72],[26,.55,.72],[27,.45,.87],[28,.55,.87],[29,.44,.88],[30,.56,.88],[31,.43,.90],[32,.57,.90]] as const)image[id]=p(x,y);
  return {t:100,aspect:4/3,image,world:[]};}
function local(f:Frame,c:Crop){return f.image.map(q=>({...q,x:(q.x-c.x)/c.width,y:(q.y-c.y)/c.height}));}
const sample=()=>{const f=frame(),c=contextCrop(f,'legs')!;assert.ok(c);return {f,c,l:local(f,c)};};
test('actual exercise identifiers route to region; neck stays face-only',()=>{assert.equal(regionOf('forward-lunge'),'legs');assert.equal(regionOf('seated-knee-extension'),'legs');assert.equal(regionOf('bird-dog'),'trunk');assert.equal(regionOf('elbow-flexion'),'arms');assert.equal(regionOf('neck-rotation'),null);});
test('context crop includes all trusted target points and torso',()=>{const {f,c,l}=sample();assert.ok(c.width*c.height<.94);for(const i of [11,12,23,24,25,26,27,28,29,30,31,32]){assert.ok(l[i]!.x>=0&&l[i]!.x<=1&&l[i]!.y>=0&&l[i]!.y<=1);}assert.equal(contextCrop({...f,aspect:0},'legs'),null);});
test('missing anchors prevent regional inference',()=>{const f=frame();f.image[23]!.visibility=.1;assert.equal(contextCrop(f,'legs'),null);});
test('same-frame remapping agrees exactly',()=>{const {f,c,l}=sample();const r=associate(f,c,'legs',l)!;assert.ok(r);assert.equal(r.points.length,10);assert.ok(r.points.every(q=>q.delta<1e-8));assert.equal(refinedAngle(r.points,f.aspect,23,25,27),180);});
test('wrong torso association rejects entire estimate',()=>{const {f,c,l}=sample();l[11]!.x+=.3;assert.equal(associate(f,c,'legs',l),null);});
test('bad individual limb point withheld; no angle without required joint',()=>{const {f,c,l}=sample();l[25]!.visibility=.1;const r=associate(f,c,'legs',l)!;assert.ok(r);assert.equal(r.points.some(q=>q.id===25),false);assert.equal(refinedAngle(r.points,f.aspect,23,25,27),null);});
test('age, nonmonotonic time, aspect and torso movement rejected',()=>{const {f,c,l}=sample();const r=associate(f,c,'legs',l)!;assert.equal(currentRefinement(r,{...f,t:281}).length,0);assert.equal(currentRefinement(r,{...f,t:99}).length,0);assert.equal(currentRefinement(r,{...f,aspect:1}).length,0);const g=frame();g.image[11]!.x+=.1;assert.equal(currentRefinement(r,g).length,0);});
test('fast local motion rejects only changed joint, stable remainder preserved',()=>{const {f,c,l}=sample();const r=associate(f,c,'legs',l)!;const g=frame();g.t=130;g.image[25]!.x+=.08;const pts=currentRefinement(r,g);assert.equal(pts.length,9);assert.equal(refinedAngle(pts,g.aspect,23,25,27),null);});
test('invalidated pending source cannot become an estimate',()=>{const {f,c,l}=sample();assert.equal(associate({...f,t:NaN},c,'legs',l),null);});
