/** Count sustained missing poses only inside active exercise time.
 * Stop at the last sampled frame on lifecycle boundaries. No inferred loss during a stall. */
export class TrackingLoss {
  private since:number|null=null;
  private last:number|null=null;
  private total=0;
  private episodes=0;
  get missing(){return this.since!==null && this.last!==null && this.last-this.since>1500;}
  breakSequence(){
    if(this.missing)this.total+=this.last!-this.since!;
    this.since=this.last=null;
  }
  sample(t:number,active:boolean,visible:boolean){
    if(!active || !Number.isFinite(t)){this.breakSequence();return;}
    if(this.last!==null && (t<=this.last || t-this.last>1000))this.breakSequence();
    const lost=this.missing;
    if(visible){
      if(lost)this.total+=t-this.since!;
      this.since=null;
    }else this.since??=this.last??t;
    this.last=t;
    if(!lost && this.missing)this.episodes++;
  }
  snapshot(){
    return {episodes:this.episodes,seconds:(this.total+(this.missing?this.last!-this.since!:0))/1000};
  }
}
