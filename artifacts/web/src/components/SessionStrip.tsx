import {memo} from "react";
import type {LiveState} from "../lib/session-view.ts";
type Lang="en"|"hi";
const copy:Record<LiveState,{en:string;hi:string}> = {
 starting:{en:"Connecting camera",hi:"कैमरा जुड़ रहा है"},
 unavailable:{en:"Camera unavailable",hi:"कैमरा उपलब्ध नहीं"},
 rest:{en:"Recovery break",hi:"आराम का समय"},
 review:{en:"Reviewing technique",hi:"तकनीक की समीक्षा"},
 guide:{en:"Watch the guide",hi:"मार्गदर्शक देखें"},
 level:{en:"Adjust phone position",hi:"फ़ोन की स्थिति ठीक करें"},
 position:{en:"Move into camera view",hi:"कैमरे के सामने आएँ"},
 calibrate:{en:"Hold still to calibrate",hi:"जाँच के लिए स्थिर रहें"},
 ready:{en:"Ready to move",hi:"व्यायाम के लिए तैयार"},
 moving:{en:"Movement tracking",hi:"गति की ट्रैकिंग"},
 holding:{en:"Hold in position",hi:"स्थिति बनाए रखें"},
};
export const SessionStrip=memo(function SessionStrip({state,completed,total,lang}:{state:LiveState;completed:number;total:number;lang:Lang}){
 const active=state==="ready"||state==="moving"||state==="holding";
 const colour=state==="unavailable"?"bg-[#fca5a5]":active?"bg-[#74e8b5]":state==="rest"?"bg-[#a8bfe8]":"bg-[#f1c27a]";
 const pct=Math.max(0,Math.min(100,completed/Math.max(1,total)*100));
 return <div className="flex min-w-0 items-center gap-3 border-t border-white/10 bg-[#101f1b] px-4 py-2 text-white">
  <div className="flex min-w-0 flex-1 items-center gap-2 text-xs font-medium" role="status" aria-live="polite">
   <span className={`size-2 shrink-0 rounded-full ${colour}`} aria-hidden="true"/>
   <span className="min-w-0 break-words">{copy[state][lang]}</span>
  </div>
  <div className="w-28 shrink-0 sm:w-40">
   <p className="mb-1 flex items-center justify-between gap-1 text-[10px] font-medium text-white/70"><span>{lang==="en"?"Sets complete":"पूरे सेट"}</span><span className="tabular-nums text-white">{completed}/{total}</span></p>
   <div role="progressbar" aria-label={lang==="en"?"Completed sets":"पूरे सेट"} aria-valuemin={0} aria-valuemax={total} aria-valuenow={completed} className="h-1.5 overflow-hidden rounded-full bg-white/15">
    <div className="h-full rounded-full bg-[#74e8b5]" style={{width:`${pct}%`}}/>
   </div>
  </div>
 </div>;
});
