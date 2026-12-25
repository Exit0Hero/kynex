import {DisplaySmoother as Base} from '../../lib/motion-experimental/src/filters.ts';
import {DisplaySmoother as Candidate} from './display-geometry-candidate.ts';
import {rng,gauss} from '../src/stats.ts';
import {measure} from '../phase13/motion.mjs';
const shape={11:[-.10,-.12],12:[.10,-.12],13:[-.15,.00],14:[.15,.00],15:[-.19,.12],16:[.19,.12],23:[-.07,.09],24:[.07,.09],25:[-.08,.23],26:[.08,.23],27:[-.08,.36],28:[.08,.36]};
const edges=[[11,12],[23,24],[11,23],[12,24],[11,13],[13,15],[12,14],[14,16],[23,25],[25,27],[24,26],[26,28]];
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const p95=a=>[...a].sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1];
function synthetic(S){const buckets={};for(const mode of ['still','translation','diagonal','rotation','articulation','scale'])for(const aspect of [.75,1,1.777])for(const fps of [10,15,30,60])for(const seed of [413,903,2531,6724]){const r=rng(seed+fps),flt=new S();let pe=[],be=[],acc=[];for(let i=0;i<fps*10;i++){const t=i/fps,truth=Array.from({length:33},()=>({x:.5,y:.5,z:0,visibility:0}));for(const [id,[x,y]] of Object.entries(shape)){let dx=0,dy=0,a=0,scale=1;let xx=x,yy=y;if(mode==='translation')dx=.14*Math.sin(t*3.6);if(mode==='diagonal'){dx=.11*Math.sin(t*3.6);dy=.10*Math.sin(t*3.6)}if(mode==='rotation')a=.7*Math.sin(t*2.9);if(mode==='scale')scale=1+.2*Math.sin(t*2.9);if(mode==='articulation'&&[13,14,15,16].includes(+id)){yy=y-.14*Math.sin(t*4);xx=x+.05*Math.sin(t*4)}truth[id]={x:.5+(scale*(xx*Math.cos(a)-yy*Math.sin(a))+dx)/aspect,y:.43+scale*(xx*Math.sin(a)+yy*Math.cos(a))+dy,z:0,visibility:1}}
const raw=truth.map(p=>({...p,x:p.x+gauss(r)*.003,y:p.y+gauss(r)*.003*aspect}));const out=flt.apply({t:i*1000/fps,aspect,image:raw,world:[]}).image;if(t<2)continue;for(const id of Object.keys(shape)){let p=truth[id],q=out[id];if(q.visibility>0)pe.push(((q.x-p.x)*aspect)**2+(q.y-p.y)**2)}for(const [a,b] of edges){const l=(o)=>Math.hypot((o[a].x-o[b].x)*aspect,o[a].y-o[b].y);if(out[a].visibility&&out[b].visibility)be.push((l(out)-l(truth))**2)}}
(buckets[mode]??=[]).push([Math.sqrt(mean(pe)),Math.sqrt(mean(be))]);}
return Object.fromEntries(Object.entries(buckets).map(([k,vs])=>[k,[mean(vs.map(v=>v[0])),mean(vs.map(v=>v[1])),p95(vs.map(v=>v[1]))].map(n=>+(n*1000).toFixed(3))]));}
console.log('scalar phase13',measure(Base),measure(Candidate));console.log('synthetic pose [point RMS, bone length RMS, p95 run bone RMS], milli-image-height',JSON.stringify({base:synthetic(Base),candidate:synthetic(Candidate)}));
