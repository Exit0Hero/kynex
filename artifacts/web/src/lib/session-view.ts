/** Presentation only. A ready camera is not evidence of an accurate clinical measurement. */
export type LiveState = "starting" | "unavailable" | "rest" | "review" | "guide" | "level" | "position" | "calibrate" | "ready" | "moving" | "holding";
export type SessionView = {
 camera: "idle" | "loading" | "running" | "error";
 phase: "live" | "rest"; guide: "intro" | "pip" | "big"; review: boolean;
 levelOk: boolean; placed: boolean; seen: boolean; status?: string;
};
export function liveState(s: SessionView): LiveState {
 if(s.camera==="error")return "unavailable";
 if(s.camera!=="running")return "starting";
 if(s.review)return "review";
 if(s.phase==="rest")return "rest";
 if(s.guide!=="pip")return "guide";
 if(!s.levelOk)return "level";
 if(!s.seen||!s.placed||s.status==="not-visible"||s.status==="wrong-view"||s.status==="placing")return "position";
 if(!s.status||s.status==="calibrating")return "calibrate";
 if(s.status==="holding")return "holding";
 if(s.status==="active")return "moving";
 return "ready";
}
export function sessionProgress(round:number,set:number,sets:number,rounds:number,rest:boolean){
 const total=Math.max(1,Math.trunc(Number.isFinite(sets*rounds)?sets*rounds:1));
 const current=Math.min(total,Math.max(1,Math.trunc(Number.isFinite(round*sets+set)?round*sets+set:1)));
 const completed=rest?current:current-1;
 return {current,total,completed,fraction:completed/total};
}
