import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type { Point } from './regional-core.ts';
export type BodyRequest={type:'init';base:string}|{type:'frame';id:number;image:ImageBitmap};
export type BodyReply={type:'ready'}|{type:'error';message:string}|{type:'result';id:number;points:Point[]|null;inferMs:number};
const ctx=self as unknown as {onmessage:((e:MessageEvent<BodyRequest>)=>void)|null;postMessage(m:BodyReply):void};
let model:PoseLandmarker|null=null;
ctx.onmessage=async({data:m})=>{
  if(m.type==='init'){
    try{const files=await FilesetResolver.forVisionTasks(`${m.base}/mediapipe/wasm`);
      // Same pinned full-body weights; stateless IMAGE inference because crop moves each frame.
      model=await PoseLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:`${m.base}/models/pose_landmarker_full.task`,delegate:'CPU'},runningMode:'IMAGE',numPoses:1,minPoseDetectionConfidence:.6,minPosePresenceConfidence:.6});
      ctx.postMessage({type:'ready'});
    }catch(e){ctx.postMessage({type:'error',message:String(e)});}return;
  }
  try{if(!model)throw Error('Regional model unavailable');const start=performance.now();
    const p=model.detect(m.image).landmarks[0];
    ctx.postMessage({type:'result',id:m.id,points:p?p.map(q=>({x:q.x,y:q.y,z:q.z,visibility:q.visibility,presence:q.presence})):null,inferMs:performance.now()-start});
  }catch(e){ctx.postMessage({type:'error',message:String(e)});}finally{m.image.close();}
};
