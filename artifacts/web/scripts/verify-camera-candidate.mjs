/** Strict candidate gate. Run AFTER the web build, from a checkout with model assets provisioned.
 * Unlike normal production fallback, a candidate cannot pass with missing secondary models.
 * Blank tensor execution proves graph wiring, not pose accuracy or mobile performance. */
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const dist=join(dirname(fileURLToPath(import.meta.url)),"..","dist");
const root=join(dist,"models","movenet");
const hash=b=>createHash("sha256").update(b).digest("hex");
const pinned={
 "exercise-videos/squat.mp4":"11626ebbd5414577754dd775b1fc90c92359a73c53a14dc777c767987ac40d96",
 "models/pose_landmarker_full.task":"5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1",
 "models/pose_landmarker_heavy.task":"64437af838a65d18e5ba7a0d39b465540069bc8aae8308de3e318aad31fcbc7b",
 "models/pose_landmarker_lite.task":"59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a",
 "models/hand_landmarker_v1.task":"fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1",
 "models/face_landmarker_v1.task":"64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
};
for(const [name,digest] of Object.entries(pinned)){
 const bytes=readFileSync(join(dist,name));
 if(hash(bytes)!==digest)throw Error("Candidate asset fingerprint mismatch: "+name);
 console.log("[candidate] verified "+name);
}
const m=JSON.parse(readFileSync(join(root,"manifest.json"),"utf8"));
if(m.tfjs!=="4.22.0"||m.movenet!==4||!m.files)throw Error("Invalid MoveNet manifest");
const verify=(name)=>{
 if(!/^(tf\.min\.js|TFJS-LICENSE|(?:lightning|thunder)\/(?:model\.json|[A-Za-z0-9_-]+\.bin))$/.test(name))throw Error("Unexpected manifest path");
 const b=readFileSync(join(root,name));
 if(typeof m.files[name]!=="string"||hash(b)!==m.files[name])throw Error("Model asset mismatch: "+name);
 return b;
};
for(const name of Object.keys(m.files))verify(name);
const temp=mkdtempSync(join(tmpdir(),"kynex-tf-smoke-"));
try{
 // Load the actual vendored browser distribution, not a different installed TFJS package.
 const bundle=join(temp,"tf.cjs");writeFileSync(bundle,verify("tf.min.js"));
 const tf=createRequire(import.meta.url)(bundle);
 if(!await tf.setBackend("cpu"))throw Error("CPU backend unavailable");
 await tf.ready();
 for(const [kind,size] of [["lightning",192],["thunder",256]]){
  const j=JSON.parse(verify(kind+"/model.json").toString("utf8"));
  if(!j.modelTopology||!Array.isArray(j.weightsManifest)||!j.weightsManifest.length)throw Error("Invalid graph "+kind);
  const specs=[],shards=[];
  for(const g of j.weightsManifest){
   if(!Array.isArray(g.paths)||!Array.isArray(g.weights))throw Error("Invalid weight group");
   specs.push(...g.weights);for(const p of g.paths)shards.push(verify(kind+"/"+p));
  }
  const b=Buffer.concat(shards);
  const model=await tf.loadGraphModel(tf.io.fromMemory({
   modelTopology:j.modelTopology,weightSpecs:specs,weightData:b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),
   format:j.format,generatedBy:j.generatedBy,convertedBy:j.convertedBy,signature:j.signature,userDefinedMetadata:j.userDefinedMetadata,
  }));
  let input=null,outputs=[];
  try{
   input=tf.tensor4d(new Int32Array(size*size*3),[1,size,size,3],"int32");
   const result=model.execute(input);outputs=Array.isArray(result)?result:[result];
   if(outputs.length!==1||outputs[0].shape.join(",")!=="1,1,17,3")throw Error("Unexpected "+kind+" graph output");
   const values=await outputs[0].data();
   if(values.length!==51||!Array.from(values).every(Number.isFinite))throw Error("Invalid "+kind+" output");
   console.log("[candidate] "+kind+" CPU graph smoke test passed (51 finite output values)");
  }finally{input?.dispose();for(const t of outputs)t.dispose();model.dispose();}
 }
}finally{rmSync(temp,{recursive:true,force:true});}
console.log("[candidate] strict asset and graph verification passed");
