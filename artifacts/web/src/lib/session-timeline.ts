/** Experimental, same-device timeline. Times use the browser's monotonic clock mapped to UTC.
 * No raw video or landmarks. A phase describes app state, not verified physical activity. */
export type Phase = 'starting'|'setup'|'exercise'|'rest'|'transition'|'feedback'|'paused'|'tracking-unavailable'|'finishing'|'unobserved';
export interface PhaseSpan { phase: Phase; exercise: string|null; from: number; to: number }
export interface TimelineEvent { at: number; exercise: string; label: string }
export interface ExerciseClock { resultId: string; exercise: string; origin: number|null }
export interface SessionTimeline { version: 1; priorUnobserved?: boolean; start: number; end: number|null; spans: PhaseSpan[]; events: TimelineEvent[]; clocks: ExerciseClock[] }
const key = (id:string)=>`kynex:session-timeline:v1:${id}`;
const phaseSet = new Set<Phase>(['starting','setup','exercise','rest','transition','feedback','paused','tracking-unavailable','finishing','unobserved']);
export const nowMs = () => Math.round(performance.timeOrigin + performance.now());
export type TimelineStorage = Pick<Storage,'getItem'|'setItem'>;
function defaultStorage(): TimelineStorage|null { try { return sessionStorage; } catch { return null; } }
export function readSessionTimeline(id:string, storage = defaultStorage()): SessionTimeline|null {
  try { const data = JSON.parse(storage?.getItem(key(id)) ?? 'null') as SessionTimeline|null;
    if(!data || data.version!==1 || !Number.isFinite(data.start) || !Array.isArray(data.spans) || !Array.isArray(data.events) || !Array.isArray(data.clocks)) return null;
    return data;
  } catch { return null; }
}
export class SessionTimelineRecorder {
  readonly data: SessionTimeline;
  private current: { phase:Phase; exercise:string|null; at:number }|null = null;
  private id: string;
  private storage: TimelineStorage | null;
  constructor(id:string, at=nowMs(), storage=defaultStorage(), startedFresh=true) {
    this.id=id;this.storage=storage;
    const previous=readSessionTimeline(id,storage);
    this.data=previous && previous.end===null ? previous : {version:1,priorUnobserved:!startedFresh,start:at,end:null,spans:[],events:[],clocks:[]};
    const last=this.data.spans.at(-1)?.to ?? this.data.start;
    if(previous && previous.end===null && at>last) this.data.spans.push({phase:'unobserved',exercise:null,from:last,to:at});
    this.persist();
  }
  private persist(){try {this.storage?.setItem(key(this.id),JSON.stringify(this.data));}catch{/* unavailable: report falls back to saved exercise data */}}
  mark(phase:Phase,exercise:string|null=null,at=nowMs()){
    if(this.data.end!==null || !phaseSet.has(phase) || !Number.isFinite(at))return;
    if(this.current?.phase===phase && this.current.exercise===exercise)return;
    if(this.current){at=Math.max(at,this.current.at);this.seal(at);}
    const last=this.data.spans.at(-1)?.to ?? this.data.start;
    at=Math.max(at,last);
    if(at>last)this.data.spans.push({phase:'unobserved',exercise:null,from:last,to:at});
    this.current={phase,exercise,at};this.persist();
  }
  private seal(at:number){
    if(!this.current)return;
    const {phase,exercise,at:from}=this.current;
    if(Number.isFinite(at) && at>from)this.data.spans.push({phase,exercise,from,to:at});
    this.current=null;
  }
  close(at=nowMs()){
    if(!this.current || !Number.isFinite(at))return;
    this.seal(at);this.persist();
  }
  event(exercise:string,label:string,at=nowMs()){
    if(this.data.end!==null || !Number.isFinite(at))return;
    this.data.events.push({exercise,label,at});this.persist();
  }
  bind(resultId:string,exercise:string,origin:number|null){
    if(this.data.end!==null)return;
    this.data.clocks=this.data.clocks.filter(c=>c.resultId!==resultId);
    this.data.clocks.push({resultId,exercise,origin:Number.isFinite(origin)?origin:null});this.persist();
  }
  finish(at=nowMs()){
    if(this.data.end!==null || !Number.isFinite(at))return;
    this.seal(at);const last=this.data.spans.at(-1)?.to ?? this.data.start;
    this.data.end=Math.max(last,at);this.persist();
  }
}
export interface SessionMinute {from:number;to:number;spans:PhaseSpan[];events:TimelineEvent[]}
/** Partition each observed/unobserved millisecond exactly once, and each event by its end minute. */
export function sessionMinutes(t:SessionTimeline,extra:readonly TimelineEvent[]=[]):SessionMinute[]{
  if(t.end===null || !Number.isFinite(t.start) || !Number.isFinite(t.end) || t.end<t.start || t.end-t.start>24*3600000)return [];
  const spans:PhaseSpan[]=[];let cursor=t.start;
  for(const s of [...t.spans].sort((a,b)=>a.from-b.from)){
    if(!phaseSet.has(s.phase)||!Number.isFinite(s.from)||!Number.isFinite(s.to)||s.to<=s.from)continue;
    const from=Math.max(cursor,s.from),to=Math.min(t.end,s.to);
    if(to<=from)continue;
    if(from>cursor)spans.push({phase:'unobserved',exercise:null,from:cursor,to:from});
    spans.push({...s,from,to});cursor=to;
  }
  if(cursor<t.end)spans.push({phase:'unobserved',exercise:null,from:cursor,to:t.end});
  const rows=Array.from({length:Math.max(1,Math.ceil((t.end-t.start)/60000))},(_,i):SessionMinute=>({from:t.start+i*60000,to:Math.min(t.end!,t.start+(i+1)*60000),spans:[],events:[]}));
  for(const s of spans){let i=Math.floor((s.from-t.start)/60000);while(i<rows.length && rows[i]!.from<s.to){const row=rows[i]!;row.spans.push({...s,from:Math.max(s.from,row.from),to:Math.min(s.to,row.to)});i++;}}
  for(const e of [...t.events,...extra].sort((a,b)=>a.at-b.at)){
    if(!Number.isFinite(e.at)||e.at<t.start||e.at>t.end)continue;
    rows[Math.max(0,Math.ceil((e.at-t.start)/60000)-1)]?.events.push(e);
  }
  return rows;
}

