import test from 'node:test';
import assert from 'node:assert/strict';
import { MovementSession, reading, supportsMovement } from './regional-movement.ts';
import type { Frame, Point } from './regional-core.ts';
const p=(x:number,y:number,z=0):Point=>({x,y,z,visibility:.99,presence:.99});
function f(t:number,head=0,shoulder=0,hip=0):Frame{
 const image=Array.from({length:33},()=>p(.5,.5));const world=image.map(q=>({...q}));
 for(const [l,r,y,w,a] of [[7,8,.18,.08,head],[11,12,.32,.16,shoulder],[23,24,.60,.12,hip]]){const rad=a!*Math.PI/180;image[l!]=p(.5+w!/2,y!);image[r!]=p(.5-w!/2,y!);world[l!]=p(Math.cos(rad)*.15,y!,Math.sin(rad)*.15);world[r!]=p(-Math.cos(rad)*.15,y!,-Math.sin(rad)*.15);}
 return {t,aspect:4/3,image,world};
}
function baseline(s:MovementSession,head=0,shoulder=0,hip=0,dt=50){let out=s.update(f(0,head,shoulder,hip));for(let t=dt;t<=1200;t+=dt)out=s.update(f(t,head,shoulder,hip));return out;}
const near=(a:number|null,b:number,tol=.01)=>assert.ok(a!==null&&Math.abs(a-b)<tol,`${a} vs ${b}`);
test('common head and torso yaw is not neck motion',()=>near(reading(f(0,35,35),'neck-rotation')?.angle??null,0));
test('trunk and pelvis rotate together without relative trunk rotation',()=>near(reading(f(0,0,40,40),'trunk-rotation')?.angle??null,0));
test('stable reference requires elapsed time rather than just frame count',()=>{const s=new MovementSession('neck-rotation');for(let i=0;i<40;i++)assert.equal(s.update(f(i*20)).phase,'reference');assert.equal(baseline(new MovementSession('neck-rotation'),0,0,0,50).phase,'steady');});
test('arbitrary reference offset is removed',()=>near(baseline(new MovementSession('neck-rotation'),20,5).change,0));
test('moving pose does not establish reference',()=>{const s=new MovementSession('neck-rotation');for(let i=0;i<35;i++)assert.equal(s.update(f(i*50,i*2)).phase,'reference');});
test('gap clears old reference and excursion',()=>{const s=new MovementSession('neck-rotation');baseline(s);s.update(f(1250,20));assert.equal(s.update(f(1500,30)).phase,'reference');});
test('nonmonotonic time and geometry change invalidate reference',()=>{const s=new MovementSession('neck-rotation');baseline(s);assert.equal(s.update(f(1100)).phase,'reference');baseline(s);assert.equal(s.update({...f(1250),aspect:1}).phase,'reference');});
test('occlusion clears reference and suppresses estimates',()=>{const s=new MovementSession('neck-rotation');baseline(s);const a=f(1250);a.image[7]!.visibility=.1;assert.equal(s.update(a).change,null);assert.equal(s.update(f(1300)).phase,'reference');});
test('rotation across wrap remains a small relative change',()=>{const s=new MovementSession('neck-rotation');baseline(s,179);const a=s.update(f(1250,-179));assert.ok(a.change!==null&&Math.abs(a.change)<3);});
test('movement away and return produce directional speed and excursion',()=>{const s=new MovementSession('neck-rotation');baseline(s);let a=s.update(f(1250,5));for(let t=1300;t<=1550;t+=50)a=s.update(f(t,30));assert.equal(a.phase,'away');const peak=a.excursion!;for(let t=1600;t<=1850;t+=50)a=s.update(f(t,0));assert.equal(a.phase,'return');assert.ok(a.excursion!>=peak);});
test('compensation cue requires persistent deviation and clears with hysteresis',()=>{const s=new MovementSession('neck-rotation');baseline(s);assert.doesNotMatch(s.update(f(1250,20,20)).cue,/Check/);let a=s.update(f(1300,20,20));for(let t=1350;t<=1650;t+=50)a=s.update(f(t,20,20));assert.match(a.cue,/Check shoulder/);assert.doesNotMatch(s.update(f(1700,0,0)).cue,/Check/);});
test('oblique neck tilt and trunk lean are not assessed',()=>{assert.equal(reading(f(0,40,0),'neck-side-bend'),null);assert.equal(reading(f(0,0,40),'side-bend'),null);});
test('unsupported exercises are not silently assigned another movement profile',()=>{assert.equal(supportsMovement('squat'),false);assert.equal(new MovementSession('squat').update(f(0)).change,null);});
test('neck tilt relative to shoulder tilt cancels common frontal tilt',()=>{const a=f(0);a.image[7]!.y+=.01;a.image[8]!.y-=.01;a.image[11]!.y+=.02;a.image[12]!.y-=.02;near(reading(a,'neck-side-bend')?.angle??null,0);});
test('trunk lean relative to initial pose uses shoulder-to-pelvis axis',()=>{const a=f(0);a.image[11]!.x+=.07;a.image[12]!.x+=.07;const r=reading(a,'side-bend');assert.ok(r&&r.angle>15&&r.angle<20);near(r!.compensation,0);});
test('reference completes at roughly same elapsed time at 15 and 30 Hz',()=>{for(const dt of [1000/15,1000/30]){const s=new MovementSession('trunk-rotation');let t=0;while(t<1300&&s.update(f(t)).phase==='reference')t+=dt;assert.ok(t>=1000&&t<=1100);}});
test('compensation evidence is typed and pending evidence remains unknown',()=>{
 const s=new MovementSession('neck-rotation');assert.equal(s.update(f(0)).compensationFlag,null);assert.equal(baseline(s).compensationFlag,false);
 assert.equal(s.update(f(1250,20,20)).compensationFlag,null);
 let a=s.update(f(1300,20,20));for(let t=1350;t<=1650;t+=50)a=s.update(f(t,20,20));assert.equal(a.compensationFlag,true);
 assert.equal(s.update(f(1700,20,10)).compensationFlag,true);assert.equal(s.update(f(1750,0,0)).compensationFlag,false);
 assert.equal(s.update(null).compensationFlag,null);
});
