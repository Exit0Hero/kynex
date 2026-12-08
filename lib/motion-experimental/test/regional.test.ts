import assert from "node:assert/strict";
import { test } from "node:test";
import { fromRegion, regionCrop, neckDiagnostic, neckChange } from "../src/regional.ts";
import type { PoseFrame } from "../src/types.ts";
const p = (x:number,y:number,z=0) => ({x,y,z,visibility:0.9,presence:0.9});
function frame(head=0,shoulder=0,tilt=0): PoseFrame {
  const f:PoseFrame={t:0,aspect:4/3,image:Array.from({length:33},()=>p(.5,.5)),world:Array.from({length:33},()=>p(0,0))};
  f.image[0]=p(.5,.2); f.image[7]=p(.56,.21+tilt);f.image[8]=p(.44,.21-tilt);f.image[11]=p(.65,.4);f.image[12]=p(.35,.4);f.image[23]=p(.6,.65);f.image[24]=p(.4,.65);
  for(const [l,r,a] of [[7,8,head],[11,12,shoulder]] as const){const rad=a*Math.PI/180;f.world[l]=p(.1*Math.cos(rad),0,.1*Math.sin(rad));f.world[r]=p(-.1*Math.cos(rad),0,-.1*Math.sin(rad));}
  return f;
}
const near=(n:number|null,v:number)=>assert.ok(n!==null&&Math.abs(n-v)<1e-9,`${n} vs ${v}`);
test("rigid head and shoulder rotation does not register as neck rotation",()=>{near(neckDiagnostic(frame(40,40)).relativeYawDeg,0);});
test("isolated neck rotation and compensated rotation are separated",()=>{near(neckDiagnostic(frame(45,15)).relativeYawDeg,30);near(neckDiagnostic(frame(-45,-15)).relativeYawDeg,-30);});
test("neutral calibration subtracts subject offset and wraps rotation",()=>{near(neckChange(neckDiagnostic(frame(25,10)),neckDiagnostic(frame(10,5))).yawDeg,10);near(neckDiagnostic(frame(-170,170)).relativeYawDeg,20);});
test("low or unknown confidence invalidates measurement and degenerate axis rejected",()=>{const f=frame(); f.image[7]!.presence=.1;assert.equal(neckDiagnostic(f).relativeYawDeg,null);delete f.image[7]!.presence;assert.equal(neckDiagnostic(f).relativeYawDeg,null);f.image[7]!.presence=.9;f.world[7]=f.world[8]!;assert.equal(neckDiagnostic(f).relativeYawDeg,null);});
test("image tilt is view gated and aspect corrected",()=>{near(neckDiagnostic(frame(0,0,.02)).relativeImageTiltDeg,Math.atan2(.04,.12*4/3)*180/Math.PI);assert.equal(neckDiagnostic(frame(60,0,.02)).relativeImageTiltDeg,null);});
test("head crop uses pixel square when not clipped and maps center back",()=>{const f=frame(); for(const i of [2,5,9,10])f.image[i]=p(.5,.22);const c=regionCrop(f,"head-neck")!;assert.ok(c);assert.equal(c.clipped,false);near(c.width*f.aspect,c.height);const q=fromRegion(c,{x:.5,y:.5})!;near(q.x,.5);near(q.y,.21);});
test("crop suppresses missing anchors, invalid aspect and clips at border",()=>{const f=frame();for(const i of [0,2,5,7,8,9,10]){f.image[i]=p(f.image[i]!.x,.02);}const c=regionCrop(f,"head-neck")!;assert.equal(c.clipped,true);assert.equal(c.y,0);f.image[0]!.visibility=.1;assert.equal(regionCrop(f,"head-neck"),null);f.aspect=NaN;assert.equal(regionCrop(f,"trunk-pelvis"),null);});
test("region mapping rejects invalid geometry or off-crop prediction",()=>{const c={x:.2,y:.2,width:.3,height:.4,clipped:false};assert.equal(fromRegion(c,{x:1.2,y:.5}),null);assert.equal(fromRegion({...c,width:-1},{x:.5,y:.5}),null);assert.equal(fromRegion({...c,x:.9},{x:.5,y:.5}),null);});
