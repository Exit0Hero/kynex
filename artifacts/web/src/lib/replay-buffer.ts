import type {ReplayFrame} from "./replay.ts";
/** Bounded two-second local replay buffer. A visible form review retains its own
 * frames until dismissal. Pictures that arrive after eviction are closed. */
export class ReplayBuffer {
 private entries:ReplayFrame[]=[];
 private review=new Set<ReplayFrame>();
 private pending=false;
 private readonly windowMs:number;
 private readonly limit:number;
 constructor(windowMs=2000,limit=120){
  this.windowMs=Number.isFinite(windowMs)?Math.max(0,windowMs):2000;
  this.limit=Number.isFinite(limit)?Math.max(1,Math.trunc(limit)):120;
 }
 get length(){return this.entries.length;}
 private dispose(entry:ReplayFrame){entry.pic?.close();entry.pic=null;}
 private evict(entry:ReplayFrame){if(!this.review.has(entry))this.dispose(entry);}
 /** Separate sets and tracking locks without invalidating an already open review. */
 interrupt(){
  if(!this.entries.length)return;
  for(const e of this.entries)this.evict(e);
  this.entries=[];
 }
 stage(pose:(ReplayFrame["pose"] & {reacquired?:boolean})|null,active:boolean){
  if(!pose||!active||!Number.isFinite(pose.t)||!Number.isFinite(pose.aspect)||pose.aspect<=0){
   this.interrupt();
   return null;
  }
  const prev=this.entries.at(-1)?.pose;
  if(pose.reacquired || (prev && (pose.t<=prev.t || pose.t-prev.t>=500 || Math.abs(pose.aspect-prev.aspect)>.01)))
   this.interrupt();
  const entry:ReplayFrame={pose,pic:null};
  this.record(entry);
  return entry;
 }
 record(entry:ReplayFrame){
  const previous=this.entries.at(-1);
  if(previous&&entry.pose.t<previous.pose.t){for(const e of this.entries)this.evict(e);this.entries=[];}
  this.entries.push(entry);
  const cutoff=entry.pose.t-this.windowMs;
  while(this.entries.length>this.limit||this.entries[0]!.pose.t<cutoff)this.evict(this.entries.shift()!);
 }
 retainReview():ReplayFrame[]{
  this.releaseReview();
  this.review=new Set(this.entries);
  return this.entries.slice();
 }
 releaseReview(){
  for(const e of this.review)if(!this.entries.includes(e))this.dispose(e);
  this.review.clear();
 }
 /** Only one bitmap request in flight, even while the review is open. */
 capture(entry:ReplayFrame,create:()=>Promise<ImageBitmap>):boolean{
  if(this.pending||!this.entries.includes(entry))return false;
  this.pending=true;
  try{
   void create().then(pic=>{
    if(this.entries.includes(entry)||this.review.has(entry)){entry.pic?.close();entry.pic=pic;}
    else pic.close();
   }).catch(()=>{}).finally(()=>{this.pending=false;});
   return true;
  }catch{this.pending=false;return false;}
 }
 clear(){
  for(const e of new Set([...this.entries,...this.review]))this.dispose(e);
  this.entries=[];this.review.clear();
  // A still pending promise may resolve; capture() closes it when no owner remains.
 }
}
