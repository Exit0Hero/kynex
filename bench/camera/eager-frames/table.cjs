const fs=require("fs");const L=fs.readFileSync(process.argv[2],"utf8").trim().split("\n");
const rows=L.map(l=>{const m=l.match(/^(T\S+ #\d) (.*)$/);const j=JSON.parse(m[2].slice(m[2].indexOf("{")));return {id:m[1],...j}});
const k=["exercise","inferenceFps","renderFps","cameraFps","dropped","droppedPct","duplicates","captureBackwards","latencyMedian","latencyP95","gapMsMedian","inferMsMedian","poseShare","subjectEvents","lost","reps","longTasksOver100"];
console.log(["run","EF",...k].join("\t"));for(const r of rows)console.log([r.id,r.ef?1:0,...k.map(x=>r[x])].join("\t"));
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1]};
for(const t of ["T5","T6"]){const g=e=>rows.filter(r=>r.id.startsWith(t)&&r.ef===e);console.log(t,"MEDIANS");for(const x of ["inferenceFps","renderFps","droppedPct","latencyMedian","latencyP95","gapMsMedian","inferMsMedian","reps"]){const a=med(g(false).map(r=>r[x])),b=med(g(true).map(r=>r[x]));console.log(" ",x,"off",a,"on",b,"change",(100*(b-a)/a).toFixed(1)+"%")}}
