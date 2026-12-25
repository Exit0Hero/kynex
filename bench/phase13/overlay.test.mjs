import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paintSkeleton,OverlayLifetime} from '../../artifacts/web/src/lib/skeleton-overlay.ts';
import {SKELETON} from '../../lib/motion/src/landmarks.ts';
import {DisplaySmoother} from '../../lib/motion-experimental/src/filters.ts';
import {measure} from './motion.mjs';

const point=(x,y)=>({x,y,z:0,visibility:.95,presence:1});
function render(entries,opts={},dims=[400,400,400,400,1],meta={}){
  const dots=[],bones=[];
  const ctx={save(){},restore(){},beginPath(){},fill(){},stroke(){},
    moveTo(x,y){bones.push([x,y]);},lineTo(x,y){bones.push([x,y]);},
    arc(x,y,r){dots.push([x,y,r]);}};
  const painted=paintSkeleton(ctx,{image:entries,...meta},SKELETON,{mirror:false,state:'good',focus:[],...opts},...dims);
  assert.equal(painted,dots.length>0||bones.length>0);
  return {dots,bones};
}
test('mirroring, contain, cover, cropping and pixel ratio follow the preview',()=>{
  const a={11:point(.4,.25)};
  assert.deepEqual(render(a,{},[400,400,800,400,1]).dots[0].slice(0,2),[160,150]);
  assert.deepEqual(render(a,{mirror:true,fit:'cover'},[400,400,800,400,1]).dots[0].slice(0,2),[280,100]);
  assert.deepEqual(render(a,{mirror:true,fit:'cover'},[800,800,800,400,2]).dots[0].slice(0,2),[560,200]);
  assert.equal(render({11:point(.05,.25)},{fit:'cover'},[400,400,800,400,1]).dots.length,0);
  assert.equal(render(a,{},undefined,{aspect:2}).dots.length,0);
});
test('hidden, invalid, suspect and out-of-bounds observations break a bone',()=>{
  const image={11:point(.3,.3),13:point(.6,.5)};
  assert.equal(render(image).bones.length,2);
  for(const bad of [{x:NaN},{presence:.1},{visibility:.2},{y:1.1}]){
    const raw={image:{...image,13:{...image[13],...bad}}};
    assert.equal(render(image,{raw,observedOnly:true}).bones.length,0);
  }
  assert.equal(render(image,{},undefined,{suspect:[11]}).bones.length,0);
  assert.equal(render(image,{observedOnly:true}).dots.length,0);
});
test('show neck landmarks only when relevant and omit scattered finger dots',()=>{
  const im={0:point(.5,.1),7:point(.3,.1),8:point(.7,.1),17:point(.3,.4),19:point(.3,.4)};
  assert.equal(render(im).dots.length,0);
  assert.equal(render(im,{focus:[0,7,8]}).dots.length,6);
});
test('a stale preview or geometry change clears exactly once',()=>{
  const l=new OverlayLifetime();
  l.mark(50,true);assert.equal(l.expire(549),false);
  l.mark(520,true);assert.equal(l.expire(600),false);
  assert.equal(l.expire(1020),true);assert.equal(l.expire(1030),false);
  l.mark(1100,true);assert.equal(l.expire(1100,true),true);
  l.mark(1200,false);assert.equal(l.expire(2100),false);
});
test('display interpolation remains inside observations and leaves the metric input untouched',()=>{
  const filter=new DisplaySmoother();
  let last=.1;
  for(let i=0;i<25;i++){
    const x=.1+i*.03;
    const f={image:[point(x,.5)],world:[point(.3,.3)],t:i*40,aspect:1};
    const out=filter.apply(f);
    assert.ok(out.image[0].x>=last && out.image[0].x<=x+1e-10);
    assert.equal(f.image[0].x,x);assert.equal(out.world,f.world);
    last=out.image[0].x;
  }
});
test('additional synthetic seeds bound stationary and moving RMS error',()=>{
  for(const seed of [903,2531,6724])for(const r of measure(DisplaySmoother,seed)){
    assert.ok(r.still<2.3 && r.slow<5 && r.medium<6 && r.fast<7,JSON.stringify(r));
  }
});
