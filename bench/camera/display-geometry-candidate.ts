// OFFLINE RESEARCH ONLY. Not imported by the patient runtime.
// Prototype: blend torso-relative vector smoothing only during coherent whole-body translation.
import type {Point3,PoseFrame} from '../../lib/motion-experimental/src/types.ts';
function alpha(c:number,dt:number){return 1/(1+1/(2*Math.PI*c*dt))}
class VectorFilter {
 x=0;y=0;dx=0;dy=0;t:number|null=null;
 filter(x:number,y:number,t:number,aspect:number){
  if(this.t===null||t<=this.t||t-this.t>=500){this.x=x;this.y=y;this.dx=this.dy=0;this.t=t;return {x,y}}
  const dt=Math.max((t-this.t)/1000,.001);
  const dx=(x-this.x)/dt,dy=(y-this.y)/dt,ad=alpha(1,dt);
  const vx=ad*dx+(1-ad)*this.dx,vy=ad*dy+(1-ad)*this.dy;
  const speed=Math.hypot(vx,vy/aspect), displacement=Math.hypot(x-this.x,(y-this.y)/aspect);
  const m=Math.min(1,Math.max(0,(displacement-.007)/.02));
  const follow=dx*this.dx+dy*this.dy/(aspect*aspect)>0?Math.min(18,100*Math.max(0,speed-.045)):0;
  const a=alpha(1.2+12*speed+follow+32*m*m*(3-2*m),dt);
  this.x=a*x+(1-a)*this.x;this.y=a*y+(1-a)*this.y;this.dx=vx;this.dy=vy;this.t=t;return {x:this.x,y:this.y};
 }
}
function usable(p:Point3|undefined){return !!p&&[p.x,p.y,p.z,p.visibility??1,p.presence??1].every(Number.isFinite)&&(p.visibility??1)>=.3&&(p.presence??1)>=.5&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;}
class Centered {
 private filters=new Map<number,VectorFilter>(); private aspect=0;private center=new VectorFilter();private centered=false;
 apply(f:PoseFrame):PoseFrame {
  if(!(f.aspect>0)||!Number.isFinite(f.aspect)||Math.abs(f.aspect-this.aspect)>.001){this.reset();this.aspect=f.aspect;}
  const torso=[11,12,23,24].map(i=>f.image[i]);const canCenter=torso.every((p,i)=>usable(p)&&(p!.visibility??1)>=.5&&!f.suspect?.includes([11,12,23,24][i]!));
  if(canCenter!==this.centered){this.reset();this.centered=canCenter;}
  let cx=0,cy=0,dx=0,dy=0;if(canCenter){for(const p of torso){cx+=p!.x/4;cy+=p!.y/4;}const c=this.center.filter(cx,cy,f.t,f.aspect||1);dx=c.x;dy=c.y;}
  return {...f,image:f.image.map((p,i)=>{
   if(!usable(p)||f.suspect?.includes(i)){this.filters.delete(i);return {...p,visibility:0}}
   let v=this.filters.get(i); if(!v){v=new VectorFilter();this.filters.set(i,v)}
   const q=v.filter(p.x-cx,p.y-cy,f.t,f.aspect||1);
   return {...p,x:Math.max(0,Math.min(1,dx+q.x)),y:Math.max(0,Math.min(1,dy+q.y))};
  })};}
 reset(){this.filters.clear();this.center=new VectorFilter();}
}

import {DisplaySmoother as Base} from '../../lib/motion-experimental/src/filters.ts';
export class DisplaySmoother {
 private base=new Base();private centered=new Centered();private previous:PoseFrame|null=null;private weight=0;
 apply(f:PoseFrame):PoseFrame {
   const a=this.base.apply(f),b=this.centered.apply(f),prev=this.previous; this.previous=f;
   let target=0;
   if(prev&&f.t>prev.t&&f.t-prev.t<=150&&Math.abs(f.aspect-prev.aspect)<.001){
    const ids=[11,12,13,14,15,16,23,24,25,26,27,28];
    const d=ids.flatMap(i=>{const p=f.image[i],q=prev.image[i];return usable(p)&&usable(q)&&(p!.visibility??1)>=.5&&(q!.visibility??1)>=.5&&!f.suspect?.includes(i)&&!prev.suspect?.includes(i)?[{x:(p!.x-q!.x)*f.aspect,y:p!.y-q!.y}]:[]});
    if(d.length===ids.length){const x=d.reduce((s,p)=>s+p.x,0)/d.length,y=d.reduce((s,p)=>s+p.y,0)/d.length;const speed=Math.hypot(x,y),error=Math.sqrt(d.reduce((s,p)=>s+(p.x-x)**2+(p.y-y)**2,0)/d.length);const coherent=Math.max(0,Math.min(1,(.65-error/Math.max(speed,.0001))/.35));target=coherent*Math.max(0,Math.min(1,(speed-.006)/.012));}
   }
   this.weight=.65*this.weight+.35*target;
   return {...a,image:a.image.map((p,i)=>{const q=b.image[i];if(!q||!usable(p)||!usable(q)||!usable(f.image[i]))return p;return {...p,x:p.x+(q.x-p.x)*this.weight,y:p.y+(q.y-p.y)*this.weight};})};
 }
 /** Offline metric: a weight near zero means the candidate was not meaningfully active. */
 get blendWeight(): number { return this.weight; }
 reset(){this.base.reset();this.centered.reset();this.previous=null;this.weight=0;}
}
