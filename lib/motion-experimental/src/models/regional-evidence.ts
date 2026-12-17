/** Day 6B: diagnostic measurements and conservative regional fusion policy. No patient decisions. */
import type { Frame, Point, Decision, FootMeasurement } from './regional-reliability.ts';
export interface Candidate { target: string; decision: Decision }
export interface HeadTilt { value: number | null; reason: string; source: 'mp-pose-full'; plane: 'image-2d' }
export interface RegionalQuality { candidates: Candidate[]; feet: FootMeasurement[]; head: HeadTilt }
/** A crop and geometric agreement do not prove identity. Keep all regional observations out of fusion votes. */
export function regionalFusionBasis(candidates: readonly Candidate[], target?: string): string {
  const found = candidates.filter(c => c.target === target);
  if (found.length !== 1) return 'regional identity unknown: missing or ambiguous diagnostic';
  const d = found[0]!.decision;
  return d.eligible ? 'regional geometric candidate only; identity unknown; no fusion vote' : 'regional withheld: ' + d.reason;
}
function point(f: Frame, id: string): Point | undefined {
  const all = f.points.filter(p => p.id === id && p.space === 'image-normalized' && p.modelId === f.modelId);
  if (all.length !== 1) return undefined;
  const p = all[0]!;
  return p.status === 'observed' && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1 ? p : undefined;
}
/** Front-view eye-line vs shoulder-line inclination; not cervical ROM. Same-model only, no cross-model depth. */
export function relativeHeadTilt(f: Frame, view: string, minPx = 15): HeadTilt {
  const blank: HeadTilt = { value: null, reason: '', source: 'mp-pose-full', plane: 'image-2d' };
  if (f.modelId !== 'mp-pose-full' || view !== 'front' || ![f.frameId,f.t,f.imageWidth,f.imageHeight,minPx].every(Number.isFinite) || f.imageWidth <= 0 || f.imageHeight <= 0 || minPx <= 0) return {...blank, reason:'requires valid primary pose and front view'};
  const line = (a: string, b: string) => {
    const p=point(f,a), q=point(f,b); if (!p || !q) return null;
    const x=(q.x-p.x)*f.imageWidth,y=(q.y-p.y)*f.imageHeight;
    return Math.hypot(x,y)>=minPx ? Math.atan2(y,x)*180/Math.PI : null;
  };
  const eyes=line('face.right_eye','face.left_eye'), shoulders=line('body.right_shoulder','body.left_shoulder');
  if (eyes===null || shoulders===null) return {...blank, reason:'eye or shoulder line missing, ambiguous or below experimental pixel floor'};
  const d=eyes-shoulders;
  return {...blank,value:((d+270)%180+180)%180-90,reason:'relative image-plane inclination only; not cervical ROM'};
}
export interface QualityFrame { regionalQuality?: RegionalQuality; executions: { role: string; target?: string; outcome: string }[] }
export interface TargetSummary { target: string; calls: number; candidates: number; withheld: number; noDiagnostic: number; skipped: number; errors: number }
export function summariseRegionalEvidence(frames: readonly QualityFrame[]) {
  const targets = new Map<string, TargetSummary>();
  const get=(target:string)=>{let x=targets.get(target);if(!x){x={target,calls:0,candidates:0,withheld:0,noDiagnostic:0,skipped:0,errors:0};targets.set(target,x);}return x;};
  const feet={left:0,right:0}; let head=0;
  for (const f of frames) {
    const q=f.regionalQuality;
    for(const e of f.executions) if(e.role==='regional') {
      const x=get(e.target??'unspecified');
      if(e.outcome==='ok') {x.calls++; const c=q?.candidates.filter(c=>c.target===e.target); if(c?.length===1){if(c[0]!.decision.eligible)x.candidates++;else x.withheld++;}else x.noDiagnostic++;}
      else if(e.outcome==='error')x.errors++;else x.skipped++;
    }
    for(const side of ['left','right'] as const) if(q?.feet.some(m=>m.side===side&&m.value!==null&&Number.isFinite(m.value)))feet[side]++;
    if(q?.head.value!==null && q?.head.value!==undefined && Number.isFinite(q.head.value))head++;
  }
  return {delivered:frames.length,targets:[...targets.values()],feet,head};
}
