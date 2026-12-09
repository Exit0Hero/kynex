import {RTM_COUNT,RTM_WIDTH,RTM_HEIGHT,decodeRTM,normalizeRTM,projectRTM,type RTMKind,type RTMPoint,type SimCC} from "./rtm-adapter.ts";
import type {Crop,Point} from "./regional-core.ts";
type Tensor=SimCC&{dispose():void};
type Session={inputNames:readonly string[];run(feeds:Record<string,Tensor>):Promise<Record<string,Tensor>>;release():Promise<void>};
type Runtime={env:{wasm:{numThreads:number;proxy:boolean;wasmPaths:string}};Tensor:new(type:"float32",data:Float32Array,dims:number[])=>Tensor;InferenceSession:{create(url:string,options:{executionProviders:string[]}):Promise<Session>}};
export class RTMRuntime {
 private runtime:Runtime|null=null;
 private session:Session|null=null;
 private kind:RTMKind|null=null;
 private readonly root:string;
 constructor(root:string){this.root=root;}
 async infer(kind:RTMKind,image:ImageBitmap,roi:Crop):Promise<{body:Point[];landmarks:Array<RTMPoint|null>}>{
  if(!this.runtime){
   const worker=self as unknown as {importScripts(...urls:string[]):void;ort?:Runtime};
   worker.importScripts(this.root+"/ort.wasm.min.js");
   if(!worker.ort)throw Error("ONNX Runtime unavailable");
   this.runtime=worker.ort;
   this.runtime.env.wasm.numThreads=1;
   this.runtime.env.wasm.proxy=false;
   this.runtime.env.wasm.wasmPaths=this.root+"/";
  }
  const ort=this.runtime;
  if(this.kind!==kind||!this.session){
   if(this.session)await this.session.release();
   this.session=null;this.kind=null;
   this.session=await ort.InferenceSession.create(this.root+"/"+kind+".onnx",{executionProviders:["wasm"]});
   this.kind=kind;
  }
  const session=this.session;
  if(session.inputNames.length!==1)throw Error("Unexpected RTM inputs");
  const canvas=new OffscreenCanvas(RTM_WIDTH,RTM_HEIGHT);
  const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("RTM canvas unavailable");
  ctx.fillStyle="#000";ctx.fillRect(0,0,RTM_WIDTH,RTM_HEIGHT);
  // Transform the whole source image into the padded subject rectangle.
  ctx.drawImage(image,-roi.x/roi.width*RTM_WIDTH,-roi.y/roi.height*RTM_HEIGHT,RTM_WIDTH/roi.width,RTM_HEIGHT/roi.height);
  const input=new ort.Tensor("float32",normalizeRTM(ctx.getImageData(0,0,RTM_WIDTH,RTM_HEIGHT).data),[1,3,RTM_HEIGHT,RTM_WIDTH]);
  let result:Record<string,Tensor>={};
  try{
   result=await session.run({[session.inputNames[0]!]:input});
   const landmarks=decodeRTM(kind,Object.values(result),roi);
   if(landmarks.length!==RTM_COUNT[kind])throw Error("Unexpected RTM output");
   return {body:projectRTM(landmarks),landmarks};
  }finally{input.dispose();for(const t of Object.values(result))t.dispose();}
 }
 async release(){const old=this.session;this.session=null;this.kind=null;if(old)await old.release();}
}
