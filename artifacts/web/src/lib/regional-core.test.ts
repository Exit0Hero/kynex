import assert from 'node:assert/strict';
import {test} from 'node:test';
import {anchors,cropFor,remap,metrics,matchedFace,TemporalGate,diagnosticCue,imageAngle,faceRollProxy,type Frame} from './regional-core.ts';
const p=(x:number,y:number,z=0)=>({x,y,z,visibility:.9,presence:.9});
function frame(t=100):Frame{const f:Frame={t,aspect:4/3,image:Array.from({length:33},()=>p(.5,.5)),world:Array.from({length:33},()=>p(0,0))};for(const [i,x,y] of [[0,.5,.22],[2,.53,.2],[5,.47,.2],[7,.55,.23],[8,.45,.23],[11,.65,.4],[12,.35,.4],[23,.6,.6],[24,.4,.6],[25,.6,.75],[26,.4,.75],[27,.6,.9],[28,.4,.9]])f.image[i!]=p(x!,y!);for(const [l,r] of [[7,8],[11,12],[23,24]]){f.world[l!]=p(.1,0);f.world[r!]=p(-.1,0);}return f;}
function turn(f:Frame,l:number,r:number,a:number){const k=a*Math.PI/180;f.world[l]=p(.1*Math.cos(k),0,.1*Math.sin(k));f.world[r]=p(-.1*Math.cos(k),0,-.1*Math.sin(k));}
const near=(a:number|null,b:number)=>assert.ok(a!==null&&Math.abs(a-b)<1e-7);
test('head crop pixel aspect and mapping',()=>{const f=frame(),c=cropFor(f,'head')!;near(c.width*f.aspect,c.height);near(remap(c,{x:.5,y:.5})!.x,.5);});
test('cropped or low confidence head is rejected',()=>{const f=frame();f.image[0]!.visibility=.1;assert.equal(cropFor(f,'head'),null);f.image[0]=p(.5,.01);assert.equal(cropFor(f,'head'),null);});
test('invalid remap rejected',()=>assert.equal(remap({x:.5,y:.5,width:.8,height:.8},{x:.5,y:.5}),null));
test('common yaw cancels and shoulder compensation separated',()=>{const f=frame();turn(f,7,8,40);turn(f,11,12,40);near(metrics(f).relativeNeckYawProxy,0);turn(f,7,8,50);near(metrics(f).relativeNeckYawProxy,10);});
test('missing shoulder confidence withholds relative neck measure',()=>{const f=frame();f.image[11]!.presence=.1;assert.equal(metrics(f).relativeNeckYawProxy,null);});
test('projected knee is 180 straight and missing ankle null',()=>{const f=frame();near(imageAngle(f,23,25,27),180);f.image[27]!.visibility=.1;assert.equal(imageAngle(f,23,25,27),null);assert.equal(metrics(f).kneeProjectedDifference,null);});
test('stale and moved face samples rejected',()=>{const f=frame();const s={t:f.t,aspect:f.aspect,crop:cropFor(f,'head')!,anchors:anchors(f)!,points:[{x:.5,y:.2}]};assert.deepEqual(matchedFace(s,f),s.points);assert.equal(matchedFace(s,frame(500)),null);const moved=frame(150);moved.image[0]!.x+=.1;assert.equal(matchedFace(s,moved),null);assert.equal(matchedFace(s,frame(90)),null);});
test('temporal gate resets on loss, gap and reversal',()=>{const g=new TemporalGate();assert.equal(g.update(1,true),false);assert.equal(g.update(50,true),false);assert.equal(g.update(100,true),true);assert.equal(g.update(600,true),false);assert.equal(g.update(601,false),false);assert.equal(g.update(602,true),false);assert.equal(g.update(500,true),false);});
test('coaching withheld while tracking unstable',()=>{const m=metrics(frame());assert.equal(diagnosticCue('neck-rotation',false,m),'Tracking not ready');assert.match(diagnosticCue('neck-rotation',true,m),/proxy/);});

test('face eye line relative to shoulder is image-plane only and withheld for oblique head',()=>{const f=frame();const face=[{x:.5,y:.2},{x:.55,y:.22},{x:.45,y:.22}];near(faceRollProxy(f,face),0);face[1]!.y=.24;near(faceRollProxy(f,face),Math.atan2(.02,.1*4/3)*180/Math.PI);turn(f,7,8,50);assert.equal(faceRollProxy(f,face),null);});
