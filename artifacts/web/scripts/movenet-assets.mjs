// Optional research assets: prepare during build, never from a patient session.
// TFJS version is fixed and npm verifies the registry tarball integrity. MoveNet graph
// version is fixed at 4; local SHA-256 manifest detects cache corruption, not upstream authenticity.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root=join(dirname(fileURLToPath(import.meta.url)),"..","public","models");
const dest=join(root,"movenet");
const version="4.22.0";
const sources={
  lightning:"https://www.kaggle.com/api/v1/models/google/movenet/tfJs/singlepose-lightning/4/download",
  thunder:"https://www.kaggle.com/api/v1/models/google/movenet/tfJs/singlepose-thunder/4/download",
};
const sha=b=>createHash("sha256").update(b).digest("hex");
const safePath=p=>/^(tf\.min\.js|TFJS-LICENSE|(?:lightning|thunder)\/(?:model\.json|[A-Za-z0-9_-]+\.bin))$/.test(p);
function valid(){
  try{
    const m=JSON.parse(readFileSync(join(dest,"manifest.json"),"utf8"));
    if(m.tfjs!==version||m.movenet!==4||!m.files||!m.files["tf.min.js"]||!m.files["TFJS-LICENSE"]||!m.files["lightning/model.json"]||!m.files["thunder/model.json"])return false;
    for(const [name,digest] of Object.entries(m.files)){
      if(!safePath(name)||!/^([a-f0-9]{64})$/.test(digest)||sha(readFileSync(join(dest,name)))!==digest)return false;
    }
    for(const kind of Object.keys(sources)){
      const model=JSON.parse(readFileSync(join(dest,kind,"model.json"),"utf8"));
      if(!Array.isArray(model.weightsManifest)||!model.weightsManifest.length)return false;
      for(const g of model.weightsManifest)for(const name of g.paths)if(!m.files[kind+"/"+name])return false;
    }
    return true;
  }catch{return false;}
}
async function download(url,maxBytes){
  const res=await fetch(url,{signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw Error("HTTP "+res.status+" for "+url);
  if(Number(res.headers.get("content-length"))>maxBytes)throw Error("Asset exceeds limit");
  const chunks=[];let total=0;
  for await(const chunk of res.body){total+=chunk.length;if(total>maxBytes)throw Error("Asset exceeds limit");chunks.push(chunk);}
  return Buffer.concat(chunks);
}
export async function provisionMoveNet(){
  if(process.env.KYNEX_MOVENET==="0"){console.log("[movenet] provisioning disabled");return;}
  if(valid()){console.log("[movenet] local assets verified");return;}
  mkdirSync(root,{recursive:true});
  const staging=mkdtempSync(join(root,".movenet-stage-"));
  const pack=join(staging,"pack");mkdirSync(pack);
  const files={};
  const put=(name,buf)=>{if(!safePath(name))throw Error("Unexpected asset path");mkdirSync(dirname(join(staging,name)),{recursive:true});writeFileSync(join(staging,name),buf);files[name]=sha(buf);};
  try{
    const args=["pack","@tensorflow/tfjs@"+version,"--registry=https://registry.npmjs.org","--ignore-scripts","--json","--pack-destination",pack];
    const raw=execFileSync(process.platform==="win32"?"npm.cmd":"npm",args,{encoding:"utf8",timeout:90000,shell:process.platform==="win32",maxBuffer:4*1024*1024});
    const item=JSON.parse(raw)[0];
    if(item.name!=="@tensorflow/tfjs"||item.version!==version||!/^[-A-Za-z0-9_.]+\.tgz$/.test(item.filename)||!item.integrity)throw Error("Unexpected TFJS package");
    const archive=join(pack,item.filename);
    // Verify the bytes match the integrity reported by npm before extracting selected files.
    const [alg,digest]=item.integrity.split("-");
    if(alg!=="sha512"||createHash("sha512").update(readFileSync(archive)).digest("base64")!==digest)throw Error("TFJS package integrity mismatch");
    put("tf.min.js",execFileSync("tar",["-xOf",archive,"package/dist/tf.min.js"],{maxBuffer:16*1024*1024,timeout:30000}));
    // The published 4.22.0 archive may omit LICENSE. Retain the upstream
    // release's actual Apache-2.0 text rather than disabling license handling.
    const entries=execFileSync("tar",["-tf",archive],{encoding:"utf8",maxBuffer:8*1024*1024,timeout:30000}).split(/\r?\n/);
    const license=entries.find(p=>/^package\/(?:LICENSE|LICENSE\.txt|LICENSE\.md)$/i.test(p));
    const licenseBytes=license
      ? execFileSync("tar",["-xOf",archive,license],{maxBuffer:256*1024,timeout:30000})
      : await download("https://raw.githubusercontent.com/tensorflow/tfjs/tfjs-v4.22.0/LICENSE",256*1024);
    if(!licenseBytes.toString("utf8").includes("Apache License")||!licenseBytes.toString("utf8").includes("Version 2.0"))throw Error("Unexpected TFJS license");
    put("TFJS-LICENSE",licenseBytes);
    for(const [kind,base] of Object.entries(sources)){
      const archivePath=join(pack,kind+".tar.gz");
      writeFileSync(archivePath,await download(base,64*1024*1024));
      // Read selected files via stdout; never extract arbitrary archive paths.
      const members=execFileSync("tar",["-tzf",archivePath],{encoding:"utf8",maxBuffer:1024*1024,timeout:30000}).split(/\r?\n/).filter(Boolean);
      const modelPaths=members.filter(p=>/^(?:\.\/)?(?:[A-Za-z0-9_-]+\/)*model\.json$/.test(p));
      if(modelPaths.length!==1)throw Error("Expected exactly one MoveNet model.json in "+kind);
      const modelPath=modelPaths[0],prefix=modelPath.slice(0,-"model.json".length);
      const extract=(name,maxBuffer)=>{const entry=prefix+name;if(!members.includes(entry))throw Error("Missing MoveNet archive member "+name);return execFileSync("tar",["-xOzf",archivePath,entry],{maxBuffer,timeout:30000});};
      const buf=extract("model.json",4*1024*1024);
      const model=JSON.parse(buf.toString("utf8"));
      if(!model.modelTopology||!Array.isArray(model.weightsManifest)||!model.weightsManifest.length)throw Error("Invalid MoveNet graph");
      put(kind+"/model.json",buf);
      const names=new Set();
      for(const group of model.weightsManifest){
        if(!Array.isArray(group.paths))throw Error("Invalid weight manifest");
        for(const name of group.paths){
          if(typeof name!=="string"||!/^[A-Za-z0-9_-]+\.bin$/.test(name))throw Error("Unexpected weight shard path");
          names.add(name);
        }
      }
      if(!names.size||names.size>32)throw Error("Unexpected shard count");
      for(const name of names)put(kind+"/"+name,extract(name,32*1024*1024));
    }
    rmSync(pack,{recursive:true,force:true});
    writeFileSync(join(staging,"manifest.json"),JSON.stringify({tfjs:version,movenet:4,sources,files},null,2));
    rmSync(dest,{recursive:true,force:true});renameSync(staging,dest);
    console.log("[movenet] Lightning + Thunder provisioned locally");
  }catch(e){
    // A missing optional graph must never prevent the original camera build.
    rmSync(staging,{recursive:true,force:true});
    if(!valid())rmSync(dest,{recursive:true,force:true});
    console.warn("[movenet] optional assets unavailable; MediaPipe remains active:",e);
  }
}
