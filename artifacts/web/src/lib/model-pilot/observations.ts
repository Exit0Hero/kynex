/** Research-only cross-model observations. Never passed to the movement engine as PoseFrame. */
export type Layout = 'coco17' | 'coco-wholebody133';
export type XY = readonly [number, number];
export type XYZ = readonly [number, number, number];
export type Point = { index: number; image: XY; score: number; estimated3d?: XYZ };
export type Person = { layout: Layout; imageSpace: 'normalized-source-image'; estimated3dSpace: 'unverified-model-native' | null; points: readonly Point[] };
export type Sample = { clip: string; frame: number; captureMs: number; model: string; latencyMs: number; persons: readonly Person[]; status: 'ok' | 'failed' };
export type RtmResult = { keypoints2d: readonly (readonly (readonly number[])[])[]; scores: readonly (readonly number[])[]; keypoints?: readonly (readonly (readonly number[])[])[] };
const finite = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const tuple = (a: readonly number[] | undefined, n: number): boolean => !!a && a.length === n && a.every(finite);
/** Explicit index correspondence; no synthetic MediaPipe points. */
export const coreMap = Object.freeze({0:0,1:2,2:5,3:7,4:8,5:11,6:12,7:13,8:14,9:15,10:16,11:23,12:24,13:25,14:26,15:27,16:28} as const);
export const footIndices = Object.freeze({leftBigToe:17,leftSmallToe:18,leftHeel:19,rightBigToe:20,rightSmallToe:21,rightHeel:22});
export function decodeResearchResult(result: RtmResult, layout: Layout, width: number, height: number): readonly Person[] {
  if (!finite(width) || !finite(height) || width <= 0 || height <= 0) throw new Error('invalid image dimensions');
  if (layout !== 'coco17' && layout !== 'coco-wholebody133') throw new Error('unknown layout');
  const count = layout === 'coco17' ? 17 : 133;
  const n = result.keypoints2d.length;
  if (result.scores.length !== n || (result.keypoints && result.keypoints.length !== n)) throw new Error('person array mismatch');
  return result.keypoints2d.map((image, p) => {
    const scores = result.scores[p]!; const world = result.keypoints?.[p];
    if (image.length !== count || scores.length !== count || (world && world.length !== count)) throw new Error('keypoint layout mismatch');
    const points: Point[] = [];
    for (let k = 0; k < count; k++) {
      const xy = image[k]; const score = scores[k]; const xyz = world?.[k];
      if (!tuple(xy, 2) || !finite(score) || (world && !tuple(xyz, 3))) throw new Error('invalid model point');
      // Coordinates outside the original image are retained as model estimates, not clamped.
      points.push({index:k,image:[xy![0]! / width,xy![1]! / height],score, ...(xyz ? {estimated3d:[xyz[0]!,xyz[1]!,xyz[2]!] as XYZ} : {})});
    }
    return {layout,imageSpace:'normalized-source-image',estimated3dSpace:world ? 'unverified-model-native' : null,points};
  });
}
/** Coverage only: multiple people and failed inference are not assumed to be the intended patient. */
export function coverage(samples: readonly Sample[], indices: readonly number[], scoreFloor: number) {
  if (!finite(scoreFloor) || !indices.length || new Set(indices).size !== indices.length || indices.some(x => !Number.isInteger(x) || x < 0)) throw new Error('invalid coverage policy');
  let eligible = 0, available = 0; const latencies: number[] = [];
  for (const s of samples) {
    if (!finite(s.latencyMs) || s.latencyMs < 0) throw new Error('invalid latency');
    latencies.push(s.latencyMs);
    if (s.status !== 'ok' || s.persons.length !== 1) continue;
    eligible++;
    const points = new Map(s.persons[0]!.points.map(p => [p.index,p]));
    if (indices.every(i => {const p = points.get(i); return !!p && finite(p.score) && p.score >= scoreFloor && p.image.every(finite);})) available++;
  }
  latencies.sort((a,b)=>a-b);
  const percentile = (q:number) => latencies.length ? latencies[Math.max(0,Math.ceil(q*latencies.length)-1)]! : null;
  return {frames:samples.length,singlePersonFrames:eligible,availableFrames:available,availability:samples.length ? available/samples.length : null,scoreFloor,latencyP50Ms:percentile(.5),latencyP95Ms:percentile(.95)};
}
export function pairFrames(a:readonly Sample[],b:readonly Sample[]): readonly (readonly [Sample,Sample])[] {
  const key = (s:Sample) => {if (!Number.isInteger(s.frame) || s.frame < 0 || !finite(s.captureMs)) throw new Error('invalid frame identity'); return JSON.stringify([s.clip,s.frame,s.captureMs]);};
  const index = (xs:readonly Sample[]) => {const m=new Map<string,Sample>();for(const s of xs){const k=key(s);if(m.has(k))throw new Error('duplicate frame');m.set(k,s);}return m;};
  const aa=index(a),bb=index(b); if(aa.size!==bb.size)throw new Error('unmatched frames');
  return [...aa].map(([k,v])=>{const w=bb.get(k);if(!w)throw new Error('unmatched frames');return [v,w] as const;});
}
