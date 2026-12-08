import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
export type Request = {type:'init';base:string}|{type:'frame';id:number;image:ImageBitmap;ts:number};
export type Reply = {type:'ready'}|{type:'error';message:string}|{type:'result';id:number;points:{x:number;y:number}[]|null;inferMs:number};
const scope=self as unknown as {onmessage:((e:MessageEvent<Request>)=>void)|null;postMessage(m:Reply):void};
let model:FaceLandmarker|null=null;
// Curated 2D face anchors: nose, outer eyes, forehead, chin, cheek and jaw outline.
const ids=[1,33,263,10,152,234,454,127,356,172,397,168];
scope.onmessage=async({data:m})=>{
  if(m.type==='init'){
    try{const files=await FilesetResolver.forVisionTasks(`${m.base}/mediapipe/wasm`);
      model=await FaceLandmarker.createFromOptions(files,{baseOptions:{modelAssetPath:`${m.base}/models/face_landmarker_v1.task`,delegate:'CPU'},runningMode:'VIDEO',numFaces:1,minFaceDetectionConfidence:.65,minFacePresenceConfidence:.65,minTrackingConfidence:.65});
      scope.postMessage({type:'ready'});
    }catch(e){scope.postMessage({type:'error',message:String(e)});}return;
  }
  try{if(!model)throw Error('Face model unavailable');const t=performance.now();const face=model.detectForVideo(m.image,m.ts).faceLandmarks[0];
    const points=face?ids.map(i=>{const p=face[i];return p?{x:p.x,y:p.y}:{x:NaN,y:NaN};}):null;
    scope.postMessage({type:'result',id:m.id,points,inferMs:performance.now()-t});
  }catch(e){scope.postMessage({type:'error',message:String(e)});}finally{m.image.close();}
};
