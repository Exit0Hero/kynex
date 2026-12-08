// Explicit research-only provisioning. No third-party model fetch during a patient session.
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {existsSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,renameSync,rmSync} from "node:fs";
import {dirname,join} from "node:path";
import {fileURLToPath} from "node:url";
const root=join(dirname(fileURLToPath(import.meta.url)),"..","public","models");
const dest=join(root,"rtm");
const version="1.22.0";
const sources={
 rtmpose:"https://download.openmmlab.com/mmpose/v1/projects/rtmposev1/onnx_sdk/rtmpose-m_simcc-body7_pt-body7_420e-256x192-e48f03d0_20230504.zip",
 rtmw:"https://download.openmmlab.com/mmpose/v1/projects/rtmw/onnx_sdk/rtmw-dw-m-s_simcc-cocktail14_270e-256x192_20231122.zip"
};
const runtimeFiles=["ort.wasm.min.js","ort-wasm-simd-threaded.mjs","ort-wasm-simd-threaded.wasm"];
const names=[...runtimeFiles,"ORT-LICENSE","rtmpose.onnx","rtmw.onnx"];
const hash=b=>createHash("sha256").update(b).digest("hex");
function valid(){
 try{
  const m=JSON.parse(readFileSync(join(dest,"manifest.json"),"utf8"));
  return m.version===version&&JSON.stringify(m.sources)===JSON.stringify(sources)&&
   names.every(name=>typeof m.files?.[name]==="string"&&hash(readFileSync(join(dest,name)))===m.files[name]);
 }catch{return false;}
}
async function download(url,max){
 const r=await fetch(url,{signal:AbortSignal.timeout(120000)});
 if(!r.ok)throw Error("HTTP "+r.status+" for "+url);
 if(Number(r.headers.get("content-length"))>max)throw Error("RTM archive too large");
 let total=0;const parts=[];
 for await(const p of r.body){total+=p.length;if(total>max)throw Error("RTM archive too large");parts.push(p);}
 return Buffer.concat(parts);
}
export async function provisionRTM(){
 // Disable by default; do not expose cached research weights to an ordinary build.
 if(process.env.KYNEX_RTM!=="1"){rmSync(join(dest,"manifest.json"),{force:true});return;}
 if(valid()){console.log("[rtm] cached research assets verified");return;}
 mkdirSync(root,{recursive:true});
 const stage=mkdtempSync(join(root,".rtm-stage-"));
 const pack=join(stage,"pack");mkdirSync(pack);
 const files={};
 const put=(name,b)=>{if(!names.includes(name)||!b.length)throw Error("Invalid RTM asset");writeFileSync(join(stage,name),b);files[name]=hash(b);};
 try{
  const json=execFileSync(process.platform==="win32"?"npm.cmd":"npm",["pack","onnxruntime-web@"+version,"--registry=https://registry.npmjs.org","--ignore-scripts","--json","--pack-destination",pack],{encoding:"utf8",timeout:120000,maxBuffer:8*1024*1024,shell:process.platform==="win32"});
  const item=JSON.parse(json)[0];
  if(item.name!=="onnxruntime-web"||item.version!==version||!/^[-A-Za-z0-9_.]+\.tgz$/.test(item.filename))throw Error("Unexpected ORT package");
  const archive=join(pack,item.filename),[alg,digest]=String(item.integrity).split("-");
  if(alg!=="sha512"||createHash("sha512").update(readFileSync(archive)).digest("base64")!==digest)throw Error("ORT npm integrity mismatch");
  for(const name of runtimeFiles)put(name,execFileSync("tar",["-xOf",archive,"package/dist/"+name],{maxBuffer:64*1024*1024,timeout:30000}));
  const list=execFileSync("tar",["-tf",archive],{encoding:"utf8",maxBuffer:8*1024*1024,timeout:30000}).split(/\r?\n/);
  const license=list.find(x=>/^package\/(LICENSE|LICENSE\.txt|LICENSE\.md)$/i.test(x));
  put("ORT-LICENSE",license?execFileSync("tar",["-xOf",archive,license],{maxBuffer:1024*1024,timeout:30000}):await download("https://raw.githubusercontent.com/microsoft/onnxruntime/v"+version+"/LICENSE",1024*1024));
  for(const [kind,url] of Object.entries(sources)){
   const zip=join(pack,kind+".zip");writeFileSync(zip,await download(url,160*1024*1024));
   // List and read a selected file only; never unpack arbitrary archive paths.
   const members=execFileSync("unzip",["-Z1",zip],{encoding:"utf8",maxBuffer:1024*1024,timeout:30000}).split(/\r?\n/);
   const models=members.filter(x=>/^(?:[A-Za-z0-9_.-]+\/)*end2end\.onnx$/.test(x)&&!x.split("/").includes(".."));
   if(models.length!==1)throw Error("Expected one end2end.onnx in "+kind+" archive");
   put(kind+".onnx",execFileSync("unzip",["-p",zip,models[0]],{maxBuffer:140*1024*1024,timeout:60000}));
  }
  rmSync(pack,{recursive:true,force:true});
  writeFileSync(join(stage,"manifest.json"),JSON.stringify({version,sources,files,researchOnly:true},null,2));
  rmSync(dest,{recursive:true,force:true});renameSync(stage,dest);
  console.log("[rtm] RTMPose + RTMW research assets provisioned locally");
 }catch(e){
  rmSync(stage,{recursive:true,force:true});
  rmSync(join(dest,"manifest.json"),{force:true});
  console.warn("[rtm] optional research assets unavailable; primary engine unaffected:",e);
 }
}
