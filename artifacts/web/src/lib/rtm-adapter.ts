import {usable,type Frame,type Point,type Crop} from "./regional-core.ts";
import {COCO_TO_MEDIAPIPE} from "./movenet-adapter.ts";

export type RTMKind="rtmpose"|"rtmw";
export const RTM_WIDTH=192, RTM_HEIGHT=256;
export const RTM_COUNT:Record<RTMKind,number>={rtmpose:17,rtmw:133};
export const WHOLEBODY_REGIONS={body:[0,17],feet:[17,23],face:[23,91],leftHand:[91,112],rightHand:[112,133]} as const;
export type RTMPoint={x:number;y:number;response:number};
export type SimCC={dims:readonly number[];data:ArrayLike<number>};
const bodyIds=[0,2,5,7,8,11,12,13,14,15,16,23,24,25,26,27,28];
/** Top-down ROI from the selected primary subject, not a second independent person detector.
 * Preserve aspect ratio; a padded ROI may extend outside the image, but decoded
 * landmarks outside the source image are never considered observed. */
export function subjectCrop(f:Frame):Crop|null{
 if(!Number.isFinite(f.aspect)||f.aspect<=0||![11,12,23,24].every(i=>usable(f.image[i])))return null;
 const p=bodyIds.map(i=>f.image[i]).filter(usable);
 if(p.length<8)return null;
 const xs=p.map(q=>q.x*f.aspect),ys=p.map(q=>q.y);
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 const h=Math.max(bottom-top,(right-left)*RTM_HEIGHT/RTM_WIDTH)*1.25;
 if(h<.15||h>2.5)return null;
 const w=h*RTM_WIDTH/RTM_HEIGHT;
 return {x:(left+right-w)/2/f.aspect,y:(top+bottom-h)/2,width:w/f.aspect,height:h};
}
function peak(data:ArrayLike<number>,offset:number,n:number):{index:number;value:number}|null{
 let index=-1,value=-Infinity;
 for(let i=0;i<n;i++){
  const v=data[offset+i]!;
  if(!Number.isFinite(v))return null;
  if(v>value){index=i;value=v;}
 }
 return index>=0&&value>0?{index,value}:null;
}
/** SimCC axis outputs are raw model responses, not calibrated probabilities.
 * Shape checks identify axes independently of export output names/order. */
export function decodeRTM(kind:RTMKind,outputs:readonly SimCC[],roi:Crop):Array<RTMPoint|null>{
 const n=RTM_COUNT[kind],nx=RTM_WIDTH*2,ny=RTM_HEIGHT*2;
 if(![roi.x,roi.y,roi.width,roi.height].every(Number.isFinite)||roi.width<=0||roi.height<=0)throw Error("Invalid RTM crop");
 if(outputs.length!==2)throw Error("Expected two SimCC axes");
 const axis=(bins:number)=>{
  const matches=outputs.filter(o=>o.dims.join(",")==="1,"+n+","+bins&&o.data.length===n*bins);
  if(matches.length!==1)throw Error("Unexpected RTM SimCC output shape");
  return matches[0]!.data;
 };
 const x=axis(nx),y=axis(ny);
 return Array.from({length:n},(_,i)=>{
  const a=peak(x,i*nx,nx),b=peak(y,i*ny,ny);
  if(!a||!b)return null;
  const u=roi.x+a.index/nx*roi.width,v=roi.y+b.index/ny*roi.height;
  return u>=0&&u<=1&&v>=0&&v<=1?{x:u,y:v,response:Math.min(a.value,b.value)}:null;
 });
}
/** Project only exact body correspondences. Preserve the full 133-point output
 * separately; never invent depth or reinterpret fingers as body joint centers. */
export function projectRTM(points:readonly (RTMPoint|null)[]):Point[]{
 if(points.length!==17&&points.length!==133)throw Error("Unexpected landmark count");
 const out:Point[]=Array.from({length:33},()=>({x:NaN,y:NaN,z:NaN,visibility:0}));
 for(let i=0;i<17;i++){
  const p=points[i];
  if(p&&Number.isFinite(p.response)&&p.response>=.6)out[COCO_TO_MEDIAPIPE[i]!]={x:p.x,y:p.y,z:NaN,visibility:Math.min(1,p.response)};
 }
 return out;
}
/** RGB canvas to normalized planar float32 tensor. */
export function normalizeRTM(rgba:ArrayLike<number>):Float32Array{
 const n=RTM_WIDTH*RTM_HEIGHT;
 if(rgba.length!==n*4)throw Error("Unexpected RTM input pixels");
 const mean=[123.675,116.28,103.53],std=[58.395,57.12,57.375];
 const data=new Float32Array(n*3);
 for(let c=0;c<3;c++)for(let i=0;i<n;i++)data[c*n+i]=(rgba[i*4+c]!-mean[c]!)/std[c]!;
 return data;
}
