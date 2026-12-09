import { memo } from "react";
import type { RangeFeedback } from "../lib/range-feedback.ts";
type Lang = "en" | "hi";
type Text = { en: string; hi: string };
const W = (en: string, hi: string): Text => ({en,hi});

/** The header and coaching dock live outside the video plane. No pose inference,
 * scoring, prescription changes or independent rep counting occur here. */
export const StudioHeader = memo(function StudioHeader({name,lang,current,total,side,diagnostic,onDiagnostic}:{
 name:string;lang:Lang;current:number;total:number;side?:string;diagnostic:boolean;onDiagnostic:()=>void;
}){
 return <header className="shrink-0 border-b border-white/10 bg-[#101f1c] px-4 pb-2.5 pt-[max(12px,env(safe-area-inset-top))]">
  <div className="flex items-center justify-between gap-3">
   <div className="min-w-0">
    <p className="text-[10px] font-semibold uppercase tracking-[.2em] text-[#9bd9c0]">KYNEX <span className="text-white/40">/</span> {lang==="en"?"Movement studio":"मूवमेंट स्टूडियो"}</p>
    <h1 className="mt-1 break-words text-xl font-semibold leading-tight text-white">{name}</h1>
    <p className="mt-1 text-xs font-medium text-white/65">{lang==="en"?`Set ${current} of ${total}`:`सेट ${current} / ${total}`}{side?` · ${side}`:""} <span className="text-[#d9b98a]" data-engine="experimental"> · {lang==="en"?"Experimental":"प्रायोगिक"}</span></p>
   </div>
   <button type="button" aria-pressed={diagnostic} onClick={onDiagnostic} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${diagnostic?"border-[#a7f2cf] bg-[#b6efd4] text-[#14382b]":"border-white/15 bg-white/[.06] text-white/90"}`}>
    <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/><circle cx="12" cy="12" r="3"/></svg>
    {lang==="en"?"Landmarks":"शरीर बिंदु"}
   </button>
  </div>
  {diagnostic&&<p className="mt-2 text-xs leading-snug text-white/75">{lang==="en"?"Research overlay only · Not a clinical measurement":"केवल शोध के लिए · नैदानिक माप नहीं"}</p>}
 </header>;
});

function RangeRail({range,lang}:{range:RangeFeedback;lang:Lang}){
 const status=range.status==="form-review"?W("Check form","तकनीक देखें"):range.status==="form-unavailable"?W("Form not assessed","तकनीक का आकलन नहीं"):range.status==="target"?W("Range target reached","गति लक्ष्य तक"):range.phase==="return"?W("Returning","वापस आ रहे हैं"):range.phase==="peak"?W("At peak","अधिकतम गति"):range.phase==="out"?W("Moving","गति में"):W("Ready","तैयार");
 const tone=range.status==="form-review"?"#f3c086":range.status==="target"?"#9bf0c5":"#d4e7de";
 return <div data-range-feedback className="min-w-0 flex-1">
  <div className="flex items-baseline justify-between gap-2 text-xs font-medium"><span className="text-white/65">{lang==="en"?"Movement range":"गति सीमा"}</span><span className="text-right text-[11px] font-semibold" style={{color:tone}}>{status[lang]}</span></div>
  <div role="progressbar" aria-label={lang==="en"?"Relative movement towards exercise target":"व्यायाम लक्ष्य की ओर गति"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(range.fraction*100)} className="relative mt-2 h-2.5 rounded-full bg-white/15">
   <div className="h-full rounded-full" style={{width:`${range.fraction*100}%`,backgroundColor:tone}}/>
   <div className="absolute -top-1 h-[18px] w-[2px] rounded-full bg-white" style={{left:`calc(${range.target*100}% - 1px)`}} aria-hidden/>
  </div>
  <p className="mt-2 text-[11px] leading-snug text-white/60">{lang==="en"?"Move only within a comfortable range.":"केवल आरामदायक सीमा में चलें।"}</p>
 </div>;
}

export const StudioDock = memo(function StudioDock({lang,isReps,count,total,holdLeft,holdFraction,range,tip,sides}:{
 lang:Lang;isReps:boolean;count:number;total:number;holdLeft:number;holdFraction:number;range:RangeFeedback|null;tip:string|null;sides:{label:string;done:number;total:number}[];
}){
 const fraction=isReps?Math.max(0,Math.min(1,count/Math.max(1,total))):Math.max(0,Math.min(1,holdFraction));
 const colour=isReps?"#9bf0c5":"#f1ce94";
 return <section className="shrink-0 border-t border-white/10 bg-[#142a24] px-4 py-2.5">
  <div className="flex items-center gap-4">
   <div className="relative size-[76px] shrink-0" role={isReps?"img":"timer"} aria-label={isReps?`${count} / ${total} ${lang==="en"?"repetitions":"बार"}`:`${holdLeft} ${lang==="en"?"seconds left":"सेकंड बाकी"}`}>
    <svg viewBox="0 0 80 80" className="absolute inset-0 size-full -rotate-90" aria-hidden><circle cx="40" cy="40" r="34" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="5"/><circle cx="40" cy="40" r="34" fill="none" stroke={colour} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${2*Math.PI*34}`} strokeDashoffset={2*Math.PI*34*(1-fraction)}/></svg>
    <div className="absolute inset-0 flex flex-col items-center justify-center leading-none" aria-hidden><span className="text-[25px] font-semibold tabular-nums text-white">{isReps?count:holdLeft}{isReps&&<span className="text-xs font-medium text-white/60">/{total}</span>}</span><span className="mt-1 text-[10px] text-white/75">{isReps?(lang==="en"?"REPS":"बार"):(lang==="en"?"SEC":"सेकंड")}</span></div>
   </div>
   {range?<RangeRail range={range} lang={lang}/>:<div className="min-w-0 flex-1"><p className="text-sm font-semibold text-white">{isReps?(lang==="en"?"Repetitions":"दोहराव"):(lang==="en"?"Hold timer":"होल्ड टाइमर")}</p><p className="mt-1 text-xs leading-snug text-white/65">{lang==="en"?"Follow the guide at your own comfortable pace.":"अपनी आरामदायक गति से मार्गदर्शक का पालन करें।"}</p></div>}
  </div>
  {sides.length>1&&<div className="mt-1.5 flex flex-wrap gap-2">{sides.map(s=><span key={s.label} className="rounded-md bg-white/[.06] px-2 py-1 text-xs text-white/85">{s.label} <span className="tabular-nums">{s.done}/{s.total}</span></span>)}</div>}
  {tip&&<p role="status" className="mt-2 rounded-lg border border-[#e4bc78]/30 bg-[#302b21] px-3 py-2 text-sm font-medium leading-snug text-[#ffe4bd]">{tip}</p>}
 </section>;
});
