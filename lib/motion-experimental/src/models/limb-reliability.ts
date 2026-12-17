/** Day 8A: observed image-plane channel reliability, not anatomical depth or clinical accuracy.
 *  Never substitutes the other limb for a missing sample. No patient engine integration. */
import { measureFrame, type BioFrame, type BioPose } from './biomechanics.ts';

const CHANNELS = ['knee flexion', 'elbow flexion', 'hip flexion proxy', 'shoulder abduction proxy'] as const;
type Channel = typeof CHANNELS[number];
type Side = 'left' | 'right';
type Sample = ReturnType<typeof measureFrame>[number];
export const LIMB_RESEARCH_POLICY = Object.freeze({ consecutive: 3, projectedRatio: 1.25, minDtMs: 10, maxDtMs: 250 });
type Context = { generation: number; exerciseId: string; width: number; height: number };
export interface SelectedLimbSample {
  channel: Channel; runIndex: number; side: Side | null;
  frameId: number; t: number; generation: number; exerciseId: string;
  imageWidth: number; imageHeight: number; value: number | null;
}
type State = { side: Side | null; pending: Side | null; streak: number; row: LimbRun };
export interface LimbRun {
  context: Context; side: Side | null; lockFrame: number | null; lockMs: number | null;
  frames: number; leftObserved: number; rightObserved: number; bothObserved: number;
  selectedObserved: number; selectedMissing: number; alternateOnly: number; unlocked: number;
  selectedIntervals: number; ambiguous: number;
  selectedMin: number | null; selectedMax: number | null;
}
function primary(f: BioFrame): BioPose | undefined {
  const ids = f.observations.flatMap((o,i) => o.role === 'primary' ? [i] : []);
  const p = ids.length === 1 ? f.anatomy[ids[0]!] : undefined;
  if (!p || p.modelId !== 'mp-pose-full' || p.frameId !== f.frameId || p.t !== f.t ||
      !Number.isSafeInteger(f.frameId) || f.frameId < 0 || !Number.isFinite(f.t) ||
      !Number.isSafeInteger(f.generation) || f.generation < 0 || !f.exerciseId ||
      !Number.isSafeInteger(p.imageWidth) || p.imageWidth <= 0 ||
      !Number.isSafeInteger(p.imageHeight) || p.imageHeight <= 0) return undefined;
  return p;
}
const sameContext = (a: Context,b: Context) => a.generation === b.generation && a.exerciseId === b.exerciseId && a.width === b.width && a.height === b.height;
function usable(m: Sample | undefined): m is Sample & { value: number; segments: number[] } {
  return !!m && m.value !== null && Number.isFinite(m.value) && m.value >= 0 && m.value <= 180 &&
    !!m.segments && m.segments.length === 2 && m.segments.every(x => Number.isFinite(x) && x >= 15);
}
function preference(l: Sample | undefined,r: Sample | undefined): Side | null {
  if (usable(l) && !usable(r)) return 'left';
  if (usable(r) && !usable(l)) return 'right';
  if (!usable(l) || !usable(r)) return null;
  // A longer *shortest projected segment* gives more image support, not proof of nearness.
  const a = Math.min(...l.segments), b = Math.min(...r.segments);
  if (a >= b * LIMB_RESEARCH_POLICY.projectedRatio) return 'left';
  if (b >= a * LIMB_RESEARCH_POLICY.projectedRatio) return 'right';
  return null;
}
function newState(context: Context): State {
  return { side: null, pending: null, streak: 0, row: { context, side: null, lockFrame: null, lockMs: null,
    frames: 0, leftObserved: 0, rightObserved: 0, bothObserved: 0, selectedObserved: 0,
    selectedMissing: 0, alternateOnly: 0, unlocked: 0, selectedIntervals: 0, ambiguous: 0, selectedMin: null, selectedMax: null } };
}
/** Per-channel, forward-only selection. Side is immutable within a generation/exercise/image context.
 *  Missing/invalid frames and skipped IDs break calibration and intervals, not the existing lock.
 *  A context boundary starts an independent run. No union of sides or across-context trajectory. */
export function summariseLimbReliability(frames: readonly BioFrame[], view: string, onSample?: (sample: SelectedLimbSample) => void) {
  const channels: readonly Channel[] = view === 'side' ? CHANNELS.slice(0,3) : view === 'front' ? CHANNELS.slice(3) : [];
  const rows = channels.map(id => ({ id, runs: [] as LimbRun[], invalidPrimary: 0 }));
  let context: Context | undefined;
  let states: State[] = [];
  let prev: BioFrame | undefined;
  let lastAccepted: BioFrame | undefined;
  let previousSelected: boolean[] = [];
  let invalidPrimary = 0, invalidOrder = 0;
  const emit = (i: number, s: State, f: BioFrame, value: number | null) => {
    if (!onSample) return;
    const c = s.row.context;
    onSample({ channel: rows[i]!.id, runIndex: rows[i]!.runs.length - 1, side: s.side,
      frameId: f.frameId, t: f.t, generation: c.generation, exerciseId: c.exerciseId,
      imageWidth: c.width, imageHeight: c.height, value });
  };
  for (const f of frames) {
    const p = primary(f);
    const same = !!p && !!context && sameContext(context, { generation: f.generation, exerciseId: f.exerciseId, width: p.imageWidth, height: p.imageHeight });
    const outOfOrder = same && !!lastAccepted && (f.frameId <= lastAccepted.frameId || f.t <= lastAccepted.t);
    if (!p || outOfOrder) {
      if (outOfOrder) invalidOrder++; else invalidPrimary++;
      for (const [i,s] of states.entries()) {
        s.pending = null; s.streak = 0; s.row.frames++;
        if (s.side) s.row.selectedMissing++; else s.row.unlocked++;
        if (!p) rows[i]!.invalidPrimary++;
        emit(i,s,f,null);
      }
      if (!context && !p) for (const row of rows) row.invalidPrimary++;
      prev = undefined; previousSelected = [];
      continue;
    }
    const next = { generation: f.generation, exerciseId: f.exerciseId, width: p.imageWidth, height: p.imageHeight };
    if (!context || !sameContext(context,next)) {
      context = next; states = rows.map(r => { const s = newState(next); r.runs.push(s.row); return s; });
      prev = undefined; previousSelected = [];
    }
    const dt = prev ? f.t - prev.t : 0;
    const adjacent = !!prev && f.frameId === prev.frameId + 1 && dt >= LIMB_RESEARCH_POLICY.minDtMs && dt <= LIMB_RESEARCH_POLICY.maxDtMs;
    const m = measureFrame(f, view);
    for (const [i,s] of states.entries()) {
      const r = s.row, id = rows[i]!.id;
      const l = m.find(x => x.id === 'left ' + id), right = m.find(x => x.id === 'right ' + id);
      const lo = usable(l), ro = usable(right);
      r.frames++; r.leftObserved += Number(lo); r.rightObserved += Number(ro); r.bothObserved += Number(lo && ro);
      const prefer = preference(l,right);
      if (lo && ro && !prefer) r.ambiguous++;
      if (!s.side) {
        if (!adjacent || prefer !== s.pending) s.streak = 0;
        s.pending = prefer;
        s.streak = prefer ? s.streak + 1 : 0;
        if (prefer && s.streak >= LIMB_RESEARCH_POLICY.consecutive) {
          s.side = prefer; r.side = prefer; r.lockFrame = f.frameId; r.lockMs = f.t;
        }
      }
      const chosen = s.side === 'left' ? l : s.side === 'right' ? right : undefined;
      const selected = usable(chosen);
      if (!s.side) r.unlocked++;
      else if (selected) {
        r.selectedObserved++;
        r.selectedMin = Math.min(r.selectedMin ?? chosen.value, chosen.value);
        r.selectedMax = Math.max(r.selectedMax ?? chosen.value, chosen.value);
        if (adjacent && previousSelected[i]) r.selectedIntervals++;
      } else {
        r.selectedMissing++;
        if (s.side === 'left' ? ro : lo) r.alternateOnly++;
      }
      previousSelected[i] = selected;
      emit(i,s,f,selected ? chosen.value : null);
    }
    prev = f; lastAccepted = f;
  }
  return { delivered: frames.length, view, invalidPrimary, invalidOrder, policy: LIMB_RESEARCH_POLICY, rows };
}
