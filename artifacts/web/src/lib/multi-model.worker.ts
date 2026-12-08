import { FilesetResolver, PoseLandmarker, HandLandmarker } from "@mediapipe/tasks-vision";
import type { Point, Crop, XY } from "./regional-core.ts";
import { RTMRuntime } from "./rtm-runtime.ts";
import type { RTMPoint } from "./rtm-adapter.ts";
import { decodeMoveNet,letterbox,isRTM,type SecondaryKind } from "./movenet-adapter.ts";
export type Request={type:"init";base:string}|{type:"frame";id:number;image:ImageBitmap;kind:SecondaryKind;roi?:Crop};
export type Reply={type:"ready";available:SecondaryKind[]}|{type:"error";message:string;kind?:SecondaryKind;id?:number}|{type:"result";id:number;kind:SecondaryKind;candidates:Point[][];inferMs:number;wholebody?:Array<RTMPoint|null>;hand?:XY[]};
type Tensor={shape:readonly number[];data():Promise<ArrayLike<number>>;dispose():void};
type Graph={execute(input:Tensor):Tensor|Tensor[];dispose():void};
type TF={ready():Promise<void>;setBackend(name:string):Promise<boolean>;loadGraphModel(url:string):Promise<Graph>;tensor4d(values:Int32Array,shape:[number,number,number,number],dtype:"int32"):Tensor};
const scope=self as unknown as {onmessage:((e:MessageEvent<Request>)=>void)|null;postMessage(m:Reply):void;importScripts(...urls:string[]):void;tf?:TF};
let handModel:HandLandmarker|null=null;
let lite:PoseLandmarker|null=null,tf:TF|null=null,base="";
let visionFiles:Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>|null=null;
let rtm:RTMRuntime|null=null;
let graph:Graph|null=null,graphKind:"lightning"|"thunder"|null=null;
async function exists(url:string){try{const r=await fetch(url,{method:"HEAD",cache:"no-store"});return r.ok&&!r.headers.get("content-type")?.includes("text/html");}catch{return false;}}
async function moveNet(image:ImageBitmap,kind:"lightning"|"thunder"):Promise<Point[][]>{
  if(!tf)throw Error("MoveNet runtime unavailable");
  if(graphKind!==kind||!graph){
    graph?.dispose();graph=null;graphKind=null;
    graph=await tf.loadGraphModel(base+"/models/movenet/"+kind+"/model.json");graphKind=kind;
  }
  const size=kind==="lightning"?192:256,b=letterbox(image.width,image.height,size);
  const canvas=new OffscreenCanvas(size,size),ctx=canvas.getContext("2d",{willReadFrequently:true});
  if(!ctx)throw Error("MoveNet input canvas unavailable");
  ctx.fillStyle="#000";ctx.fillRect(0,0,size,size);ctx.drawImage(image,b.x,b.y,b.width,b.height);
  const rgba=ctx.getImageData(0,0,size,size).data,rgb=new Int32Array(size*size*3);
  for(let i=0,j=0;i<rgba.length;i+=4,j+=3){rgb[j]=rgba[i]!;rgb[j+1]=rgba[i+1]!;rgb[j+2]=rgba[i+2]!;}
  const input=tf.tensor4d(rgb,[1,size,size,3],"int32");
  let outputs:Tensor[]=[];
  try{
    const got=graph.execute(input);outputs=Array.isArray(got)?got:[got];
    if(outputs.length!==1||outputs[0]!.shape.join(",")!=="1,1,17,3")throw Error("Unexpected MoveNet graph shape");
    return [decodeMoveNet(await outputs[0]!.data(),b)];
  }finally{input.dispose();for(const o of outputs)o.dispose();}
}
async function heavyCandidates(image:ImageBitmap):Promise<Point[][]>{
  if(!visionFiles)throw Error("Heavy model runtime unavailable");
  // One on-demand precision pass. Do not retain the 30 MB specialist in memory.
  const model=await PoseLandmarker.createFromOptions(visionFiles,{baseOptions:{modelAssetPath:base+"/models/pose_landmarker_heavy.task",delegate:"CPU"},runningMode:"IMAGE",numPoses:2,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6});
  try{return model.detect(image).landmarks.map(p=>p.map(q=>({x:q.x,y:q.y,z:q.z,visibility:q.visibility,presence:q.presence})));}
  finally{model.close();}
}
function liteCandidates(image:ImageBitmap):Point[][]{if(!lite)throw Error("Lite model unavailable");return lite.detect(image).landmarks.map(p=>p.map(q=>({x:q.x,y:q.y,z:q.z,visibility:q.visibility,presence:q.presence})));}
scope.onmessage=async({data:m})=>{
  if(m.type==="init"){
    base=m.base;const available:SecondaryKind[]=[];
    try{
      const files=await FilesetResolver.forVisionTasks(base+"/mediapipe/wasm");visionFiles=files;
      lite=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:base+"/models/pose_landmarker_lite.task",delegate:"CPU"},runningMode:"IMAGE",numPoses:2,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6});
      available.push("lite");
      if(await exists(base+"/models/pose_landmarker_heavy.task"))available.push("heavy");
      if(await exists(base+"/models/hand_landmarker_v1.task"))available.push("hand");
    }catch{/* optional */}
    try{
      const root=base+"/models/movenet";
      if(await exists(root+"/tf.min.js")){
        scope.importScripts(root+"/tf.min.js");tf=scope.tf??null;
        // CPU worker first: do not compete with the primary model's GPU context.
        if(!tf||!await tf.setBackend("cpu"))throw Error("TFJS CPU backend unavailable");
        await tf.ready();
        if(await exists(root+"/lightning/model.json"))available.push("lightning");
        if(await exists(root+"/thunder/model.json"))available.push("thunder");
      }
    }catch{tf=null;}
    const rtmRoot=base+"/models/rtm";
    if(await exists(rtmRoot+"/manifest.json")&&await exists(rtmRoot+"/ort.wasm.min.js")){
      if(await exists(rtmRoot+"/rtmpose.onnx"))available.push("rtmpose");
      if(await exists(rtmRoot+"/rtmw.onnx"))available.push("rtmw");
    }
    if(available.length)scope.postMessage({type:"ready",available});
    else scope.postMessage({type:"error",message:"No secondary models available"});
    return;
  }
  try{
    const t=performance.now();
    let candidates:Point[][],wholebody:Array<RTMPoint|null>|undefined,hand:XY[]|undefined;
    if(m.kind==="hand"){
      if(!visionFiles||!m.roi)throw Error("Hand ROI/runtime unavailable");
      const roi=m.roi;
      if(![roi.x,roi.y,roi.width,roi.height].every(Number.isFinite)||roi.x<0||roi.y<0||roi.width<=0||roi.height<=0||roi.x+roi.width>1||roi.y+roi.height>1)throw Error("Invalid hand ROI");
      handModel??=await HandLandmarker.createFromOptions(visionFiles,{baseOptions:{modelAssetPath:base+"/models/hand_landmarker_v1.task",delegate:"CPU"},runningMode:"IMAGE",numHands:2,minHandDetectionConfidence:.65,minHandPresenceConfidence:.65});
      const c=new OffscreenCanvas(256,256),ctx=c.getContext("2d");if(!ctx)throw Error("Hand canvas unavailable");
      ctx.drawImage(m.image,roi.x*m.image.width,roi.y*m.image.height,roi.width*m.image.width,roi.height*m.image.height,0,0,256,256);
      const found=handModel.detect(c).landmarks;
      if(found.length===1&&found[0]!.length===21){
        const mapped=found[0]!.map(p=>({x:roi.x+p.x*roi.width,y:roi.y+p.y*roi.height}));
        if(found[0]!.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1))hand=mapped;
      }
      candidates=[];
    }
    else if(isRTM(m.kind)){
      if(!m.roi)throw Error("Missing selected subject ROI");
      graph?.dispose();graph=null;graphKind=null;
      rtm??=new RTMRuntime(base+"/models/rtm");
      try{const result=await rtm.infer(m.kind,m.image,m.roi);candidates=[result.body];wholebody=result.landmarks;}
      finally{await rtm.release();}
    }
    else if(m.kind==="lite")candidates=liteCandidates(m.image);
    else if(m.kind==="heavy")candidates=await heavyCandidates(m.image);
    else candidates=await moveNet(m.image,m.kind);
    scope.postMessage({type:"result",id:m.id,kind:m.kind,candidates,inferMs:performance.now()-t,...(wholebody?{wholebody}:{}),...(hand?{hand}:{})});
  }catch(e){scope.postMessage({type:"error",id:m.id,kind:m.kind,message:String(e)});}
  finally{m.image.close();}
};
