/** One admission decision for all optional anatomical models. The continuous
 * primary pose stream is never scheduled here. No specialist waits in a queue. */
export type Specialist="multi"|"body"|"face";
export type SpecialistState={kind:Specialist;ready:boolean;busy:boolean;cold?:boolean};
export class SpecialistScheduler {
  private last:Specialist="face";
  private previous:number|null=null;
  private slow=0;
  private healthy=0;
  private pauseUntil=0;
  admit(t:number,states:readonly SpecialistState[]):Specialist|null {
    if(!Number.isFinite(t))return null;
    if(this.previous!==null){
      const gap=t-this.previous;
      if(gap<=0)return null;
      if(gap>=1000){this.healthy=0;this.slow=0;this.pauseUntil=t+1000;}
      else if(gap>85){this.healthy=0;this.slow++;if(this.slow>=3)this.pauseUntil=t+2000;}
      else {this.slow=0;this.healthy=Math.min(12,this.healthy+1);}
    }
    this.previous=t;
    if(t<this.pauseUntil||states.some(s=>s.busy))return null;
    const order:Specialist[]=["multi","body","face"];
    for(let i=1;i<=order.length;i++){
      const k=order[(order.indexOf(this.last)+i)%order.length]!;
      if(states.some(s=>s.kind===k&&s.ready&&(!s.cold||this.healthy>=12))){this.last=k;return k;}
    }
    return null;
  }
}
