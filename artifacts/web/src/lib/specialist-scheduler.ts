/** Admission control for optional research models only. Primary inference is never gated.
 * Conservative starting thresholds, subject to physical device A/B validation. */
export type Specialist="multi"|"body"|"face";
export type SpecialistState={kind:Specialist;ready:boolean;busy:boolean;cold?:boolean};
const GOOD_GAP=48,GOOD_COST=40,SEVERE_GAP=85,SEVERE_COST=80,RECOVERY_MS=2000,WARM_FRAMES=12;
export class SpecialistScheduler {
 private last:Specialist="face";
 private previous:number|null=null;
 private observed:number|null=null;
 private cost:number|null=null;
 private healthy=0;
 private strikes=0;
 private pauseUntil=0;
 private pressure(t:number,severe:boolean){
  this.healthy=0;
  this.strikes++;
  if(severe||this.strikes>=2)this.pauseUntil=Math.max(this.pauseUntil,t+RECOVERY_MS);
 }
 /** End-to-end primary processing time (including onFrame/render callbacks), not just model inference. */
 observePrimary(t:number,elapsed:number){
  if(t!==this.previous||this.observed===t||!Number.isFinite(elapsed)||elapsed<0)return;
  this.observed=t;this.cost=elapsed;
  if(elapsed>GOOD_COST)this.pressure(t,elapsed>SEVERE_COST);
 }
 admit(t:number,states:readonly SpecialistState[]):Specialist|null {
  if(!Number.isFinite(t)||(this.previous!==null&&t<=this.previous))return null;
  if(this.previous!==null){
   const gap=t-this.previous;
   if(gap>GOOD_GAP)this.pressure(t,gap>SEVERE_GAP);
   else if(this.cost!==null&&this.cost<=GOOD_COST){this.strikes=0;this.healthy=Math.min(WARM_FRAMES,this.healthy+1);}
   else this.healthy=0;
  }
  this.previous=t;this.cost=null;
  if(t<this.pauseUntil||this.healthy<WARM_FRAMES||states.some(s=>s.busy))return null;
  const order:Specialist[]=["multi","body","face"];
  for(let i=1;i<=order.length;i++){
   const k=order[(order.indexOf(this.last)+i)%order.length]!;
   if(states.some(s=>s.kind===k&&s.ready)){this.last=k;return k;}
  }
  return null;
 }
}
