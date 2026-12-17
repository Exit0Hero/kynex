/** Day 6A experimental regional quality checks. No identity or accuracy certification. */
export interface Point { id: string; x: number; y: number; status: string; space: string; modelId: string; }
export interface Frame { frameId: number; t: number; imageWidth: number; imageHeight: number; modelId: string; points: Point[] }
export interface Roi { x: number; y: number; width: number; height: number }
export type Decision = { eligible: boolean; reason: string; anchors: string[] };
const reject = (reason: string): Decision => ({ eligible: false, reason, anchors: [] });
function valid(f: Frame) { return Number.isFinite(f.t) && Number.isFinite(f.frameId) && Number.isFinite(f.imageWidth) && Number.isFinite(f.imageHeight) && f.imageWidth > 0 && f.imageHeight > 0; }
function pick(f: Frame, id: string): Point | undefined {
  const p = f.points.filter(p => p.id === id && p.modelId === f.modelId && p.space === 'image-normalized' && p.status === 'observed' && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1);
  return p.length === 1 ? p[0] : undefined;
}
const dist = (f: Frame, a: Point, b: Point) => Math.hypot((a.x-b.x)*f.imageWidth,(a.y-b.y)*f.imageHeight);
/** Crop + matching observed anchors are only geometric evidence. Overlap can still defeat this check. */
export function regionalAssociation(primary: Frame, secondary: Frame, target: string | undefined, roi: Roi | undefined, fraction = 0.15): Decision {
  if (!valid(primary) || !valid(secondary) || primary.frameId !== secondary.frameId || primary.t !== secondary.t || primary.imageWidth !== secondary.imageWidth || primary.imageHeight !== secondary.imageHeight) return reject('frame mismatch');
  if (primary.modelId !== 'mp-pose-full' || !roi || ![roi.x,roi.y,roi.width,roi.height,fraction].every(Number.isFinite) || roi.width <= 0 || roi.height <= 0 || fraction <= 0 || fraction >= 0.5) return reject('missing crop or invalid gate');
  const W=primary.imageWidth,H=primary.imageHeight;
  const inside=(p:Point)=>p.x*W>=roi.x && p.x*W<=roi.x+roi.width && p.y*H>=roi.y && p.y*H<=roi.y+roi.height;
  const max=Math.hypot(roi.width,roi.height)*fraction;
  if (secondary.modelId === 'mp-hand' && (target === 'left hand' || target === 'right hand')) {
    const side=target==='left hand'?'left':'right',other=side==='left'?'right':'left';
    const id=`body.${side}_wrist`,a=pick(primary,id),b=pick(secondary,id),c=pick(primary,`body.${other}_wrist`);
    if (!a || !b || !inside(a) || !inside(b)) return reject('target wrist absent, ambiguous or outside crop');
    if (dist(primary,a,b)>max) return reject('wrist disagreement');
    if (c && inside(c)) return reject('competing wrist inside crop');
    return {eligible:true,reason:'geometric wrist agreement only; identity unverified',anchors:[id]};
  }
  if (secondary.modelId === 'mp-face' && target === 'face') {
    const ids=['face.nose','face.left_eye','face.right_eye'];
    const pairs=ids.map(id=>[pick(primary,id),pick(secondary,id)] as const);
    if (pairs.some(([a,b])=>!a||!b||!inside(a)||!inside(b))) return reject('face anchors absent, ambiguous or outside crop');
    if (pairs.some(([a,b])=>dist(primary,a!,b!)>max)) return reject('face anchor disagreement');
    return {eligible:true,reason:'geometric face agreement only; identity unverified',anchors:ids};
  }
  return reject('unsupported target');
}
export interface FootMeasurement { side:'left'|'right'; value:number|null; reason:string; source:'mp-pose-full'; plane:'image-2d'; }
/** Heel-to-toe inclination, not ankle ROM. Never uses 3D or imputes missing points. */
export function footPitch(f: Frame, side: 'left'|'right', view: string, minPx=15): FootMeasurement {
  const out:FootMeasurement={side,value:null,reason:'',source:'mp-pose-full',plane:'image-2d'};
  if (!valid(f)||f.modelId!=='mp-pose-full'||view!=='side'||!Number.isFinite(minPx)||minPx<=0) return {...out,reason:'requires valid pose and side view'};
  const h=pick(f,`body.${side}_heel`),t=pick(f,`body.${side}_foot_index`);
  if (!h||!t) return {...out,reason:'heel or toe not reliably observed'};
  if (dist(f,h,t)<minPx) return {...out,reason:'foot below experimental pixel floor'};
  return {...out,value:Math.atan2((t.y-h.y)*f.imageHeight,Math.abs((t.x-h.x)*f.imageWidth))*180/Math.PI,reason:'image-plane proxy; not clinical ROM; camera roll uncorrected'};
}
