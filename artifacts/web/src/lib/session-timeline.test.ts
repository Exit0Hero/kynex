import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SessionTimelineRecorder,sessionMinutes,readSessionTimeline,type TimelineStorage} from './session-timeline.ts';
import {buildSessionPdf,reportLines,type PdfSession,type PdfExercise} from './session-pdf.ts';
const base=Date.parse('2026-12-17T10:00:00Z');
const memory=():TimelineStorage=>{const m=new Map<string,string>();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>{m.set(k,v)}}};
const exercise:PdfExercise={id:'camera-result',exercise:{name:{en:'Squat'}},mode:'camera',status:'done',target:{sets:2,reps:2,holdSeconds:null,side:'both',unit:'deg'},setsDone:2,repsFull:2,repsPartial:0,holdsDone:0,durationSeconds:120,best:85,quality:null,visibleRatio:1,feeling:null,faults:[],reps:[{set:1,side:null,startMs:1000,endMs:2000,full:true,progress:1,heldMs:0,faults:[]},{set:2,side:null,startMs:91000,endMs:92000,full:true,progress:1,heldMs:0,faults:[]}],holds:[]};
const report:PdfSession={id:'session',day:'2026-12-17',startedAt:new Date(base).toISOString(),endedAt:new Date(base+180000).toISOString(),status:'completed',checkIn:{pain:4},painAfter:3,totals:{repsFull:2,repsPartial:0,holds:0,quality:null},exercises:[exercise]};
function fixture(){
  const storage=memory();const rec=new SessionTimelineRecorder('session',base,storage);
  rec.mark('starting',null,base);rec.mark('setup','Squat',base+2000);rec.mark('exercise','Squat',base+10000);
  rec.mark('rest','Squat',base+55000);rec.mark('setup','Squat',base+95000);rec.mark('exercise','Squat',base+100000);
  rec.mark('transition','Squat',base+130000);rec.mark('setup','Manual exercise',base+132000);rec.mark('exercise','Manual exercise',base+135000);
  rec.event('Manual exercise','Manual rep 1, set 1',base+140000);rec.mark('paused','Manual exercise',base+145000);rec.mark('exercise','Manual exercise',base+153000);
  rec.mark('feedback',null,base+170000);rec.mark('finishing',null,base+178000);rec.bind('camera-result','Squat',base+10000);rec.finish(base+180000);
  return {storage,t:readSessionTimeline('session',storage)!};
}
test('whole session partitions every millisecond with a rest crossing minute boundaries',()=>{
  const {t}=fixture();const rows=sessionMinutes(t);assert.equal(rows.length,3);
  const rest=rows.flatMap(r=>r.spans).filter(s=>s.phase==='rest');assert.deepEqual(rest.map(s=>s.to-s.from),[5000,35000]);
  assert.equal(rows.flatMap(r=>r.spans).reduce((sum,s)=>sum+s.to-s.from,0),180000);
  for(const row of rows){assert.equal(row.spans[0]!.from,row.from);assert.equal(row.spans.at(-1)!.to,row.to);row.spans.forEach((s,i)=>{if(i)assert.equal(s.from,row.spans[i-1]!.to)})}
  assert.equal(rows.flatMap(r=>r.events).length,1);
});
test('exact boundary events assigned once; duplicates in phase callbacks do not split intervals',()=>{
  const rec=new SessionTimelineRecorder('test',base,memory());rec.mark('exercise','A',base);rec.mark('exercise','A',base+30000);rec.event('A','tap',base+60000);rec.finish(base+60001);
  const rows=sessionMinutes(rec.data);assert.equal(rows[0]!.events.length,1);assert.equal(rows[1]!.events.length,0);assert.equal(rec.data.spans.length,1);
});
test('reload/resume records unknown elapsed time rather than fabricating a rest',()=>{
  const storage=memory();const a=new SessionTimelineRecorder('same',base,storage);a.mark('setup','A',base);a.mark('exercise','A',base+5000);a.close(base+10000);
  const b=new SessionTimelineRecorder('same',base+70000,storage);b.mark('setup','B',base+70000);b.finish(base+80000);
  assert.deepEqual(b.data.spans.map(s=>[s.phase,s.to-s.from]),[['setup',5000],['exercise',5000],['unobserved',60000],['setup',10000]]);
});
test('full report uses actual camera origin and exact UTC timestamps; manual taps, rest, setup, transition and pause appear',()=>{
  const {t}=fixture();const lines=reportLines(report,t).map(l=>l.text).join('\n');
  for(const expected of ['10:00:55.000-10:01:00.000 UTC | Scheduled rest','10:01:00.000-10:01:35.000 UTC | Scheduled rest','10:00:11.000-10:00:12.000 UTC | Rep 1','10:01:41.000-10:01:42.000 UTC | Rep 2','Manual rep 1','Exercise transition / saving','Setup / positioning / instruction','Paused','Final session save','Minute 3'])assert.ok(lines.includes(expected),expected);
  assert.ok(buildSessionPdf(report,t).length>0);
});
test('missing anchor and legacy report explicitly disclose unavailable timing',()=>{
  const {t}=fixture();assert.match(reportLines(report,{...t,clocks:[]}).map(l=>l.text).join('\n'),/2 camera events could not be aligned/);
  assert.match(reportLines(report).map(l=>l.text).join('\n'),/Full-session phase timestamps unavailable/);
});
test('storage failure does not interrupt the exercise or PDF fallback',()=>{
  const s:TimelineStorage={getItem(){throw Error('blocked')},setItem(){throw Error('quota')}};
  const r=new SessionTimelineRecorder('blocked',base,s);r.mark('setup',null,base);r.finish(base+1000);
  assert.equal(readSessionTimeline('blocked',s),null);assert.ok(buildSessionPdf(report,r.data).length>0);
});
test('resumed session with no local history is clearly labelled partial',()=>{
  const rec=new SessionTimelineRecorder('new-device',base,memory(),false);rec.mark('exercise','A',base);rec.finish(base+1000);
  assert.match(reportLines(report,rec.data).map(l=>l.text).join('\n'),/earlier session time is unavailable/);
});
test('download path: saved phase recording -> report -> actual Blob URL and named PDF',async()=>{
  const {storage}=fixture();
  const {downloadSessionPdf}=await import('./session-pdf.ts');
  const original=Object.getOwnPropertyDescriptor(globalThis,'document');
  let href='';let filename='';let removed=false;
  const anchor={href:'',download:'',click(){href=this.href;filename=this.download},remove(){removed=true}};
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>anchor,body:{appendChild(){}}}});
  const timer=globalThis.setTimeout;
  // Do not leave the unit-test runner waiting for the browser's delayed URL cleanup.
  globalThis.setTimeout=((callback:()=>void,ms:number)=>{const handle=timer(callback,ms);handle.unref();return handle}) as typeof setTimeout;
  try{
    downloadSessionPdf(report,readSessionTimeline('session',storage));
    assert.ok(removed);assert.equal(filename,'Kynex-session-2026-12-17.pdf');
    const response=await fetch(href);assert.equal(response.headers.get('content-type'),'application/pdf');
    const bytes=new Uint8Array(await response.arrayBuffer());assert.match(new TextDecoder().decode(bytes),/^%PDF-1.4/);
    const {writeFileSync}=await import('node:fs');
    if(process.env.KYNEX_TEST_PDF_PATH)writeFileSync(process.env.KYNEX_TEST_PDF_PATH,bytes);
  }finally{
    globalThis.setTimeout=timer;URL.revokeObjectURL(href);
    if(original)Object.defineProperty(globalThis,'document',original);else Reflect.deleteProperty(globalThis,'document');
  }
});
test('one storage write per transition and immutable end timestamp',()=>{
  let writes=0;
  const rec=new SessionTimelineRecorder('test',base,{getItem:()=>null,setItem:()=>{writes++}});
  for(let i=0;i<100;i++)rec.mark(i%2?'rest':'exercise','A',base+i*1000);
  rec.finish(base+100000);
  rec.finish(base+110000);
  rec.bind('invalid','A',null);
  assert.equal(writes,102);
  assert.equal(rec.data.end,base+100000);
  assert.equal(rec.data.clocks.length,0);
  assert.equal(rec.data.spans.length,100);
});
test("onset before counting is disclosed, not silently shifted or double counted",()=>{
 const {t}=fixture();
 t.clocks[0]!.origin=base+8500;
 const lines=reportLines(report,t).map(l=>l.text).join("\n");
 assert.match(lines,/overlaps Setup/);
 assert.match(lines,/Export device time/);
 assert.match(lines,/Confidence: unassessed/);
 assert.match(lines,/10:00:09.500-10:00:10.500 UTC/);
});
