import {test} from "node:test";
import assert from "node:assert/strict";
import {measurementFrame,observationValid} from "./measurement-frame.ts";
import type {Frame} from "./regional-core.ts";
function frame(t=100):Frame{const p={x:.5,y:.5,z:0,visibility:.95,presence:.95};return {t,aspect:1,image:Array.from({length:33},()=>({...p})),world:Array.from({length:33},()=>({...p}))};}
test("cropped and absent raw observations cannot be revived by smoothing",()=>{
 const raw=frame(),smooth=frame();raw.image[25]!.y=1.01;raw.image[27]!.visibility=.1;raw.image[13]!.presence=.2;
 const out=measurementFrame(raw,smooth);
 for(const i of [25,27,13]){assert.equal(out.image[i]!.visibility,0);assert.equal(out.image[i]!.presence,0);assert.equal(out.world[i]!.visibility,0);}
 assert.equal(smooth.image[25]!.visibility,.95);assert.equal(out.image[11]!.visibility,.95);
});
test("a secondary disagreement cannot erase valid primary measurements or replace 3D coordinates",()=>{
 const raw=frame(),smooth=frame(),c={t:100,status:"compared" as const,agreed:1,disagreed:1,compared:2,points:[{id:25,point:{x:.4,y:.4},state:"disagreed" as const},{id:26,point:{x:.4,y:.4},state:"agreed" as const}]};
 assert.equal(measurementFrame(raw,smooth,c).image[25]!.visibility,.95);
 assert.deepEqual(measurementFrame(raw,smooth,c).world[25],smooth.world[25]);
 assert.deepEqual(measurementFrame(raw,smooth,c).world[26],smooth.world[26]);
 assert.equal(measurementFrame(raw,smooth,{...c,t:99}).image[25]!.visibility,.95);
});
test("invalid confidence and coordinates are rejected",()=>{const p=frame().image[0]!;for(const q of [{...p,x:NaN},{...p,visibility:NaN},{...p,visibility:undefined},{...p,presence:Infinity},{...p,visibility:2}])assert.equal(observationValid(q),false);});
