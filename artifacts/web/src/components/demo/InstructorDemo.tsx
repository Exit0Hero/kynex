import { useState } from "react";
import { ExerciseDemo } from "./ExerciseDemo.tsx";
type Side="left"|"right";
type Clip={src:string;seconds:number;viewNote?:{en:string;hi:string}};
type Entry={default?:Clip;left?:Clip;right?:Clip};
/** Populate only with approved, licensed exercise demonstrations matching the prescribed view and side.
 * Serve from public/exercise-videos/; no third-party requests or unverified videos. */
const clips:Partial<Record<string,Entry>>={
  squat:{default:{src:"/exercise-videos/squat.mp4",seconds:4.52,
    viewNote:{en:"Demo: side angle. Face your camera during the exercise.",hi:"प्रदर्शन बगल से है। व्यायाम करते समय अपने कैमरे की ओर मुँह रखें।"}}},
};
export function instructorClip(exerciseId:string,side?:Side):Clip|undefined{
  const e=clips[exerciseId];const c=side?e?.[side]:e?.default;
  if(!c||!/^\/exercise-videos\/[a-zA-Z0-9_-]+\.mp4$/.test(c.src)||!Number.isFinite(c.seconds)||c.seconds<=0)return undefined;
  return c;
}
export function InstructorDemo({exerciseId,side,lang,compact,dark,className}:{exerciseId:string;side?:Side;lang:"en"|"hi";compact:boolean;dark:boolean;className:string}){
  const c=instructorClip(exerciseId,side);
  const [failed,setFailed]=useState<string|null>(null);
  if(c&&failed!==c.src)return <div className={"relative min-h-0 overflow-hidden bg-[#eaf4ee] "+className}>
    <video key={c.src} src={c.src} muted playsInline autoPlay loop preload="auto" className="absolute inset-0 size-full object-contain" onError={()=>setFailed(c.src)} aria-label={lang==="en"?"Instructor exercise demonstration":"प्रशिक्षक का व्यायाम प्रदर्शन"}/>
    {c.viewNote&&<p className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/65 px-2 py-1 text-center text-[11px] leading-tight text-white">{c.viewNote[lang]}</p>}
  </div>;
  return <div className={"relative flex min-h-0 flex-col "+className}>
    <ExerciseDemo exerciseId={exerciseId} lang={lang} fill compact={compact} dark={dark} className="min-h-0 flex-1 !rounded-none"/>
    <span className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/60 px-2 py-1 text-[10px] text-white">{lang==="en"?"Illustrated guide":"चित्रित मार्गदर्शक"}</span>
  </div>;
}
