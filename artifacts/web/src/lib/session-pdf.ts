import { sessionMinutes, type SessionTimeline, type TimelineEvent } from "./session-timeline.ts";
/** Dependency-free, on-device PDF export from the authorised saved session report.
 * Rep/hold times are relative to the first movement-track frame, NOT session wall-clock.
 * No analysis inference, raw landmarks, videos, or extra network requests. */
export interface PdfEvent {
  set: number; side: string | null; startMs: number; endMs: number; faults: readonly string[];
}
export interface PdfExercise {
  id?: string;
  exercise: { name: { en: string } }; mode: 'camera' | 'manual'; status: string;
  target: { sets: number; reps: number | null; holdSeconds: number | null; side: string; unit: string };
  setsDone: number; repsFull: number; repsPartial: number; holdsDone: number; durationSeconds: number;
  best: number | null; quality: number | null; visibleRatio: number | null; feeling: string | null;
  reps: readonly (PdfEvent & { peak?: number; analysis?: {
    phases?: {outMs:number;peakMs:number;returnMs:number}|null;
    confidence?: {level:string}; formUnassessed?: readonly string[];
    rom?: {excursion:number|null}; reliability?: {angleSource:string;plane:string}|null;
  } | null; full: boolean; progress: number; heldMs: number })[];
  holds: readonly (PdfEvent & { completed: boolean; seconds: number })[];
  faults: readonly { id: string; message: { en: string }; count: number }[];
  /** Approved 24 Dec 2026: confirmed form faults with times from the track start (camera-measured only). */
  formEvents?: readonly { fault: string; side: string | null; startMs: number; endMs: number }[];
  capture?: { trackingLosses: number | null; lostSeconds: number | null; uncertainAttempts?: number; cameraFallback?: string | null; manualReps?: number; manualHolds?: number } | null;
}
export interface PdfSession {
  id: string; day: string; startedAt: string; endedAt: string | null; status: string;
  checkIn: { pain: number } | null; painAfter: number | null;
  totals: { repsFull: number; repsPartial: number; holds: number; quality: number | null };
  exercises: readonly PdfExercise[];
}
export interface MinuteRow { from: number; to: number; full: number; partial: number; holds: number; incompleteHolds: number; events: string[] }
const number = (v: number | null | undefined, suffix = '') => typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v * 10) / 10}${suffix}` : 'Not recorded';
const timestamp = (sec: number) => {const n=Math.max(0,Math.floor(sec));return `${Math.floor(n/60).toString().padStart(2,'0')}:${(n%60).toString().padStart(2,'0')}`;};
const validTime = (e: Pick<PdfEvent, "startMs" | "endMs">) => Number.isFinite(e.startMs) && Number.isFinite(e.endMs) && e.startMs >= 0 && e.endMs >= e.startMs && e.endMs <= 7200000;
function labelFaults(e: PdfExercise, ids: readonly string[]) { return ids.length ? ids.map(id => e.faults.find(f=>f.id===id)?.message.en ?? id).join('; ') : 'No form flag recorded'; }
/** Assign each event once, by end timestamp; an exact minute boundary belongs to the minute that just ended. */
export function minuteRows(e: PdfExercise): MinuteRow[] {
  if (e.mode !== 'camera') return [];
  const timed = [...e.reps,...e.holds].filter(validTime);
  if (!timed.length) return [];
  const last = Math.max(...timed.map(r=>r.endMs));
  const indexOf=(ms:number)=>Math.max(0,Math.ceil(ms/60000)-1);
  const rows = Array.from({length: indexOf(last)+1},(_,i):MinuteRow=>({from:i*60,to:Math.min((i+1)*60,last/1000),full:0,partial:0,holds:0,incompleteHolds:0,events:[]}));
  e.reps.forEach((r,i)=>{if(!validTime(r))return;const row=rows[indexOf(r.endMs)]!;if(r.full)row.full++;else row.partial++;row.events.push(`${timestamp(r.startMs/1000)}-${timestamp(r.endMs/1000)} | Rep ${i+1} | Set ${r.set}${r.side?' | '+r.side:''} | ${r.full?'complete':'partial'} | ${number(r.progress*100,'%')} of target | hold ${number(r.heldMs/1000,' s')} | ${labelFaults(e,r.faults)}`);});
  e.holds.forEach((h,i)=>{if(!validTime(h))return;const row=rows[indexOf(h.endMs)]!;if(h.completed)row.holds++;else row.incompleteHolds++;row.events.push(`${timestamp(h.startMs/1000)}-${timestamp(h.endMs/1000)} | Hold ${i+1} | Set ${h.set}${h.side?' | '+h.side:''} | ${h.completed?'complete':'incomplete'} | ${number(h.seconds,' s')} | ${labelFaults(e,h.faults)}`);});
  return rows;
}
type Line = { text: string; style: 'title'|'heading'|'body'|'note' };
const phaseLabel = {starting:'Session starting',setup:'Setup / positioning / instruction',exercise:'Exercise active (app state)',rest:'Scheduled rest',transition:'Exercise transition / saving',feedback:'Exercise or session feedback',paused:'Paused', 'tracking-unavailable':'Tracking unavailable','finishing':'Final session save',unobserved:'Unobserved / disconnected'} as const;
const utc=(ms:number)=>new Date(ms).toISOString().slice(11,23);
const duration=(ms:number)=> (ms/1000).toFixed(3)+' s';
function timelineLines(r:PdfSession,t:SessionTimeline):Line[]{
  const lines:Line[]=[];
  const add=(text:string,style:Line['style']='body')=>lines.push({text,style});
  const events:TimelineEvent[]=[];
  let unaligned=0;
  for(const e of r.exercises){
    if(e.mode!=='camera')continue;
    const c=t.clocks.find(v=>v.resultId===e.id);
    for(const [kind,moves] of [['Rep',e.reps],['Hold',e.holds]] as const){
      moves.forEach((x,i)=>{
        if(c?.origin==null||!validTime(x)||t.end===null||c.origin+x.startMs<t.start||c.origin+x.endMs>t.end){unaligned++;return;}
        const status='full' in x?(x.full?'complete':'partial'):(x.completed?'complete':'incomplete');
        const metric='progress' in x?number(x.progress*100,'% of target'):number(x.seconds,' s');
        const from=c.origin+x.startMs, to=c.origin+x.endMs;
        const overlaps=t.spans.filter(s=>s.from<to&&s.to>from&&(s.phase!=="exercise"||s.exercise!==e.exercise.name.en));
        const note=overlaps.length ? " | overlaps "+[...new Set(overlaps.map(s=>phaseLabel[s.phase]))].join(", ") : "";
        events.push({at:c.origin+x.endMs,exercise:e.exercise.name.en,label:`${utc(c.origin+x.startMs)}-${utc(c.origin+x.endMs)} UTC | ${kind} ${i+1} | Set ${x.set}${x.side?' | '+x.side:''} | ${status} | ${metric} | ${duration(to-from)} | ${labelFaults(e,x.faults)}${note}`});
      });
    }
  }
  const rows=sessionMinutes(t,events);
  if(!rows.length){add('Full session timeline unavailable: recording incomplete or invalid.','note');return lines;}
  add('Full session minute-by-minute timeline','heading');
  add(`App clock (UTC): ${new Date(t.start).toISOString()} to ${new Date(t.end!).toISOString()}`);
  if(t.priorUnobserved)add('This recording began on resume without earlier device history; earlier session time is unavailable.','note');
  const local = new Intl.DateTimeFormat("en-GB",{dateStyle:"short",timeStyle:"medium"});
  add(`Export device time (${local.resolvedOptions().timeZone}): ${local.format(t.start)} to ${local.format(t.end!)}`);
  add('Intervals use the device monotonic clock. The app phase is not proof of physical activity; network/server timestamps are listed separately. Times are UTC.','note');
  const totals=new Map<string,number>();
  for(const row of rows) for(const span of row.spans) totals.set(span.phase,(totals.get(span.phase)??0)+span.to-span.from);
  for(const [phase,ms] of totals) add(`${phaseLabel[phase as keyof typeof phaseLabel]}: ${duration(ms)}`);
  if(unaligned)add(`${unaligned} camera events could not be aligned to the full session clock; see exercise-relative detail below.`,'note');
  for(const [i,row] of rows.entries()){
    add(`Minute ${i+1} | elapsed ${timestamp((row.from-t.start)/1000)}-${timestamp((row.to-t.start)/1000)} | ${utc(row.from)}-${utc(row.to)} UTC`,'heading');
    // Chronological, within-minute interval segments. An exercise event is listed once, by completion.
    const entries=[...row.spans.map(s=>({at:s.from,text:`${utc(s.from)}-${utc(s.to)} UTC | ${phaseLabel[s.phase]}${s.exercise?' | '+s.exercise:''} | ${duration(s.to-s.from)}`})),...row.events.map(e=>({at:e.at,text:`${utc(e.at)} UTC | ${e.exercise} | ${e.label}`}))].sort((a,b)=>a.at-b.at);
    for(const entry of entries)add(entry.text);
    if(!row.events.length)add('No timestamped rep/hold or manual count recorded in this minute.','note');
  }
  return lines;
}
export function reportLines(r: PdfSession, timeline?:SessionTimeline|null): Line[] {
  if(r.status==='in-progress'||!r.endedAt)throw new Error('Finish the session before exporting.');
  const lines: Line[]=[]; const add=(text:string,style:Line['style']='body')=>lines.push({text,style});
  add('Exercise session report','title');
  add(`Session date: ${r.day} | Status: ${r.status}`);
  add(`Session reference: ${r.id}`);
  add(`Started: ${r.startedAt} | Ended: ${r.endedAt}`);
  const elapsed=(Date.parse(r.endedAt)-Date.parse(r.startedAt))/1000;
  add(`Session elapsed: ${elapsed>=0&&Number.isFinite(elapsed)?timestamp(elapsed):'Not recorded'} | Exercises recorded: ${r.exercises.length}`);
  add(`Complete reps: ${r.totals.repsFull} | Partial reps: ${r.totals.repsPartial} | Completed holds: ${r.totals.holds}`);
  add(`Pain before: ${number(r.checkIn?.pain,'/10')} | Pain after: ${number(r.painAfter,'/10')}`);
  add('Camera observations are estimates, not a diagnosis or a validated clinical assessment. No flag does not establish correct form.','note');
  add('The exercise-relative sections below use each camera exercise first recorded movement frame, not the session start. Setup, pauses and transitions are shown on the full-session clock only when recorded.','note');
  if(timeline) lines.push(...timelineLines(r,timeline));
  else add('Full-session phase timestamps unavailable on this device for this session. Exercise-relative detail follows.','note');
  r.exercises.forEach((e,i)=>{
    add(`${i+1}. ${e.exercise.name.en}`,'heading');
    add(`Mode: ${e.mode} | Status: ${e.status} | Exercise elapsed (includes setup/rest): ${timestamp(e.durationSeconds)}`);
    add(`Prescribed: ${e.target.sets} sets; ${e.target.reps===null?number(e.target.holdSeconds,' s hold'):e.target.reps+' reps'}; side: ${e.target.side} | Sets done: ${e.setsDone}`);
    add(`Complete reps: ${e.repsFull} | Partial reps: ${e.repsPartial} | Completed holds: ${e.holdsDone} | Feeling: ${e.feeling??'Not recorded'}`);
    if(e.mode==='camera'){
      add(`Camera best value: ${number(e.best,e.target.unit?' '+e.target.unit:'')} | Visible frames (exercise total): ${number(e.visibleRatio===null?null:e.visibleRatio*100,'%')}`);
      add(`Pose loss while counting (episodes): ${number(e.capture?.trackingLosses)} | Pose loss time: ${number(e.capture?.lostSeconds,' s')} | Unconfirmed attempts: ${number(e.capture?.uncertainAttempts)}`);
      // Camera failed mid-exercise (criteria 2026-12-23 manual fallback): tapped work is in the totals, never in the rep rows.
      if(e.capture?.manualReps||e.capture?.manualHolds) add(`Camera failed during this exercise${e.capture.cameraFallback?` (${e.capture.cameraFallback})`:''}. Counted by tapping afterwards, not measured by the camera: ${e.capture.manualReps??0} reps, ${e.capture.manualHolds??0} holds. The rows below are the camera-measured reps only.`,'note');
      add("Tracking unavailable also includes positioning, tilt and camera movement. A missing flag does not verify form. Target % measures movement progress, not accuracy.","note");
      e.reps.forEach((rep,j)=>{
        const a=rep.analysis, ph=a?.phases;
        const unit=e.target.unit?" "+e.target.unit:"";
        add(`Rep ${j+1} | ${duration(rep.endMs-rep.startMs)} | Peak ${number(rep.peak,unit)} | Excursion from rest ${number(a?.rom?.excursion,unit)} | ${a?.reliability ? a.reliability.angleSource+" "+a.reliability.plane : "Source unspecified"} | Confidence: ${a?.confidence?.level??"unassessed"}${ph?" | Out / peak / return (ms): "+[ph.outMs,ph.peakMs,ph.returnMs].join(" / "):" | Phases unavailable"}${a?.formUnassessed?.length?" | Unassessed: "+a.formUnassessed.join(", "):""}`);
      });
      for(const f of e.faults) add(`Form flag: ${f.message.en} (${f.count} recorded)`);
      for(const m of (e.formEvents??[]).filter(validTime)){const i=e.reps.findIndex(r=>m.startMs>=r.startMs-300&&m.startMs<=r.endMs+300);add(`Form moment ${timestamp(m.startMs/1000)}-${timestamp(m.endMs/1000)} from exercise start${i>=0?` | Rep ${i+1}`:' | between reps'}${m.side?' | '+m.side:''} | ${e.faults.find(f=>f.id===m.fault)?.message.en??m.fault} (camera, confirmed form check)`);}
      const rows=minuteRows(e);
      if(!rows.length)add('Minute detail unavailable: no valid timestamped rep or hold was saved.','note');
      else {
        add('Minute-by-minute (events assigned by completion time)','heading');
        for(const row of rows){add(`${timestamp(row.from)} to ${timestamp(row.to)} | Full ${row.full} | Partial ${row.partial} | Holds ${row.holds} | Incomplete holds ${row.incompleteHolds}`,'heading');
          if(!row.events.length)add('No completed/partial rep or hold recorded in this interval; activity and visibility are unknown.','note');
          for(const event of row.events)add(event);}
        const missing=[...e.reps,...e.holds].filter(x=>!validTime(x)).length;
        if(missing)add(`${missing} saved event(s) lack valid timestamps and are excluded from minute rows.`, 'note');
        add('Timeline ends at the last timestamped movement; any later elapsed time is not allocated.','note');
      }
    } else add('Manual counting: totals only in saved exercise data; when available, tap/hold timestamps are in the full-session timeline. Range, visibility and form were not captured.','note');
  });
  if(!r.exercises.length)add('No exercises saved for this session.','note');
  return lines;
}
// Standard PDF fonts are Latin. Export the English exercise labels, normalize common typographic characters,
// and explicitly replace unsupported glyphs rather than corrupting PDF bytes.
const ascii=(v:string)=>v.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[–—−]/g,'-').replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/°/g,' deg').replace(/[^\x20-\x7e]/g,'?');
const literal=(s:string)=>`(${ascii(s).replace(/[\\()]/g,'\\$&')})`;
function wrap(s:string,max:number):string[]{const out:string[]=[];let rest=ascii(s);while(rest.length>max){let split=rest.lastIndexOf(' ',max);if(split<=0)split=max;out.push(rest.slice(0,split));rest=rest.slice(split).trimStart();}out.push(rest);return out;}
export function buildSessionPdf(r: PdfSession,timeline?:SessionTimeline|null): Uint8Array { return buildPdf(reportLines(r,timeline),'Private session report'); }
/** Plain text lines as a PDF, with the Kynex header and a page footer. */
export function buildPdf(lines: readonly Line[],footer:string): Uint8Array {
  const pages:string[][]=[];let commands:string[]=[];let y=760;
  const text=(s:string,x:number,y:number,size:number,bold=false,color='0.12 0.19 0.27')=>`BT /${bold?'F2':'F1'} ${size} Tf ${color} rg 1 0 0 1 ${x} ${y} Tm ${literal(s)} Tj ET`;
  function page(){commands=[`0.06 0.15 0.22 rg 0 790 595 52 re f`,text('KYNEX  |  QI Spine',40,810,15,true,'1 1 1')];pages.push(commands);y=760;}
  page();
  for(const l of lines){
    const size=l.style==='title'?22:l.style==='heading'?12:10;const spacing=l.style==='title'?29:l.style==='heading'?17:14;
    const segments=wrap(l.text,l.style==='title'?23:l.style==='heading'?43:52);const height=segments.length*spacing+4;
    if(y-height<45)page();
    for(const s of segments){if(y<55)page();commands.push(text(s,40,y,size,l.style==='title'||l.style==='heading',l.style==='note'?'0.31 0.38 0.44':undefined));y-=spacing;}y-=4;
  }
  for(let i=0;i<pages.length;i++)pages[i]!.push(text(`${footer} | Page ${i+1} of ${pages.length}`,40,25,9,false,'0.31 0.38 0.44'));
  const objects:string[]=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  const kids:number[]=[];for(const p of pages){const id=objects.length+1; const stream=p.join('\n')+'\n';kids.push(id);objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${id+1} 0 R >>`,`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);}
  objects[1]=`<< /Type /Pages /Count ${kids.length} /Kids [${kids.map(id=>`${id} 0 R`).join(' ')}] >>`;
  let file='%PDF-1.4\n';const offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(file.length);file+=`${i+1} 0 obj\n${objects[i]}\nendobj\n`;}
  const xref=file.length;file+=`xref\n0 ${offsets.length}\n0000000000 65535 f \n${offsets.slice(1).map(o=>`${String(o).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new TextEncoder().encode(file);
}
export function downloadSessionPdf(r: PdfSession,timeline?:SessionTimeline|null): void {
  savePdf(buildSessionPdf(r,timeline),`Kynex-session-${r.day.replace(/[^0-9-]/g,'')}.pdf`);
}
export function savePdf(bytes: Uint8Array,name: string): void {
  const blob=new Blob([new Uint8Array(bytes)],{type:'application/pdf'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;
  try {document.body.appendChild(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
}
