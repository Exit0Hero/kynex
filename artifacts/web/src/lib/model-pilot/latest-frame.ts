/** Research scheduler, not connected to the accepted camera. Caller owns capture timestamps. */
export type Frame<T> = { captureMs:number; value:T; release:()=>void };
export class LatestFrame<T,R> {
  private running=false;
  private pending:Frame<T>|undefined;
  private epoch=0;
  private active=true;
  private lastCapture=-Infinity;
  private infer:(frame:Frame<T>)=>Promise<R>;
  private deliver:(result:R,captureMs:number)=>void;
  private onError:(error:unknown)=>void;
  constructor(infer:(frame:Frame<T>)=>Promise<R>,deliver:(result:R,captureMs:number)=>void,onError:(error:unknown)=>void=()=>{}){this.infer=infer;this.deliver=deliver;this.onError=onError;}
  submit(frame:Frame<T>):boolean {
    if(!this.active || !Number.isFinite(frame.captureMs) || frame.captureMs<=this.lastCapture){frame.release();return false;}
    this.lastCapture=frame.captureMs;
    if(this.running){const old=this.pending;this.pending=frame;old?.release();}else{void this.run(frame);}
    return true;
  }
  reset():void {this.epoch++;this.lastCapture=-Infinity;const old=this.pending;this.pending=undefined;old?.release();}
  stop():void {this.active=false;this.reset();}
  private async run(frame:Frame<T>):Promise<void>{
    this.running=true;const epoch=this.epoch;
    try{const result=await this.infer(frame);if(this.active&&epoch===this.epoch)this.deliver(result,frame.captureMs);}
    catch(e){if(this.active&&epoch===this.epoch)this.onError(e);}
    finally{try{frame.release();}finally{this.running=false;const next=this.pending;this.pending=undefined;if(next){if(this.active)void this.run(next);else next.release();}}}
  }
}
