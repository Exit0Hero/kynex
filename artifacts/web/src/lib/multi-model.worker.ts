import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import type { Point } from "./regional-core.ts";
export type Request={type:"init";base:string}|{type:"frame";id:number;image:ImageBitmap};
export type Reply={type:"ready"}|{type:"error";message:string}|{type:"result";id:number;candidates:Point[][];inferMs:number};
const scope=self as unknown as {onmessage:((e:MessageEvent<Request>)=>void)|null;postMessage(m:Reply):void};
let model:PoseLandmarker|null=null;
scope.onmessage=async({data:m})=>{
  if(m.type==="init"){
    try{
      const files=await FilesetResolver.forVisionTasks(m.base+"/mediapipe/wasm");
      model=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:m.base+"/models/pose_landmarker_lite.task",delegate:"CPU"},runningMode:"IMAGE",numPoses:2,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6});
      scope.postMessage({type:"ready"});
    }catch(e){scope.postMessage({type:"error",message:String(e)});}
    return;
  }
  try{
    if(!model)throw Error("Secondary pose model not ready");
    const t=performance.now();
    const candidates=model.detect(m.image).landmarks.map(p=>p.map(q=>({x:q.x,y:q.y,z:q.z,visibility:q.visibility,presence:q.presence})));
    scope.postMessage({type:"result",id:m.id,candidates,inferMs:performance.now()-t});
  }catch(e){scope.postMessage({type:"error",message:String(e)});}
  finally{m.image.close();}
};
