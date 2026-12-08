/** Claude's performance experiment, recovered from perf/day1 (1a0df2d, 43d1131).
 * Opt-in only; read at page load. Do not change default capture resolution. */
function read(key:string):string|null{try{return localStorage.getItem(key);}catch{return null;}}
export const perfLightAsync=read("kynex-perf-light-async")==="1";
export const perfCapture640=read("kynex-perf-capture")==="640";
export function perfSwitches():Record<string,string>{
 const on:Record<string,string>={};if(perfLightAsync)on.lightAsync="1";if(perfCapture640)on.capture="640";return on;
}
export const SMALL_W=32,SMALL_H=24;
const pending=new WeakMap<HTMLVideoElement,Promise<Uint8ClampedArray|null>>();
/** Share at most one pending light sample per video across UI and diagnostics.
 * The optional browser resize is not a guarantee of off-thread work. Reject
 * samples from a stopped/replaced media stream and always release bitmaps. */
export function smallPicture(video:HTMLVideoElement,canvas:HTMLCanvasElement):Promise<Uint8ClampedArray|null>{
 const existing=pending.get(video);if(existing)return existing;
 if(typeof createImageBitmap!=="function"||video.readyState<2)return Promise.resolve(null);
 const source=video.srcObject;
 const task=(async()=>{
  const bmp=await createImageBitmap(video,{resizeWidth:SMALL_W,resizeHeight:SMALL_H,resizeQuality:"low"});
  try{
   if(video.srcObject!==source||video.readyState<2)return null;
   if(canvas.width!==SMALL_W)canvas.width=SMALL_W;if(canvas.height!==SMALL_H)canvas.height=SMALL_H;
   const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)return null;
   ctx.drawImage(bmp,0,0);return ctx.getImageData(0,0,SMALL_W,SMALL_H).data;
  }finally{bmp.close();}
 })().catch(()=>null).finally(()=>{pending.delete(video);});
 pending.set(video,task);return task;
}
