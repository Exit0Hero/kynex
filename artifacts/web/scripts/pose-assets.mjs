// Puts the body-tracking files where the web app serves them, so nothing loads from
// another website at run time and camera video never leaves the device:
//   public/mediapipe/wasm/  MediaPipe's runtime, copied from the installed package
//   public/models/          Google's pose model (Apache-2.0), downloaded once and
//                           checked against a fixed fingerprint (SHA-256)
// Runs before every build and before the dev server. Both folders are git-ignored.
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const webRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

// 1. MediaPipe runtime.
// pnpm links each dependency into this package's own node_modules.
const pkgDir = join(webRoot, "node_modules", "@mediapipe", "tasks-vision");
if (!existsSync(join(pkgDir, "wasm"))) throw new Error("[pose-assets] @mediapipe/tasks-vision is not installed: run pnpm install.");
const wasmOut = join(webRoot, "public", "mediapipe", "wasm");
mkdirSync(wasmOut, { recursive: true });
cpSync(join(pkgDir, "wasm"), wasmOut, { recursive: true });

// 2. Pose model, pinned to version 1 and its fingerprint.
const MODEL = {
  file: "pose_landmarker_full.task",
  url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task",
  sha256: "5134a3aad27a58b93da0088d431f366da362b44e3ccfbe3462b3827a839011b1",
};
const modelDir = join(webRoot, "public", "models");
const modelPath = join(modelDir, MODEL.file);
const fingerprint = (buf) => createHash("sha256").update(buf).digest("hex");

if (existsSync(modelPath) && fingerprint(readFileSync(modelPath)) === MODEL.sha256) {
  console.log("[pose-assets] ready");
} else {
  mkdirSync(modelDir, { recursive: true });
  console.log(`[pose-assets] downloading ${MODEL.file} (9 MB)...`);
  const res = await fetch(MODEL.url);
  if (!res.ok) throw new Error(`[pose-assets] download failed: HTTP ${res.status} from ${MODEL.url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (fingerprint(buf) !== MODEL.sha256) {
    throw new Error("[pose-assets] the downloaded pose model doesn't match its fingerprint; refusing to use it.");
  }
  writeFileSync(`${modelPath}.part`, buf);
  renameSync(`${modelPath}.part`, modelPath);
  console.log("[pose-assets] ready");
}

 // 3. Optional research specialists. A failed download must not break the original engine.
const optionalModels = [
  {
    file: "hand_landmarker_v1.task",
    url: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
    sha256: "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1",
  },
  {
    file: "pose_landmarker_heavy.task",
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task",
    sha256: "64437af838a65d18e5ba7a0d39b465540069bc8aae8308de3e318aad31fcbc7b",
  },
  {
    file: "pose_landmarker_lite.task",
    url: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",
    sha256: "59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a",
    // https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite
  },
  {
    file: "face_landmarker_v1.task",
    url: "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
    sha256: "64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff",
    // https://huggingface.co/litert-community/MediaPipe-FaceLandmarker
  },
];
const { unlinkSync } = await import("node:fs");
for (const model of optionalModels) {
  const path = join(modelDir, model.file);
  const valid = () => existsSync(path) && fingerprint(readFileSync(path)) === model.sha256;
  try {
    if (!valid()) {
      const res = await fetch(model.url, { signal: AbortSignal.timeout(30000) });
      if (!res.ok) throw new Error("Download HTTP " + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      if (fingerprint(buf) !== model.sha256) throw new Error("Model fingerprint mismatch");
      writeFileSync(path + ".part", buf);
      renameSync(path + ".part", path);
    }
    console.log("[pose-assets] " + model.file + " ready");
  } catch (e) {
    if (existsSync(path) && !valid()) unlinkSync(path);
    if (existsSync(path + ".part")) unlinkSync(path + ".part");
    console.warn("[pose-assets] " + model.file + " unavailable; original tracking unaffected:", e);
  }
}

// Research-only independent pose model; missing assets never block primary tracking.
const { provisionMoveNet } = await import("./movenet-assets.mjs");
await provisionMoveNet();

// RTM models are opt-in research assets; ordinary builds do not activate them.
const { provisionRTM } = await import("./rtm-assets.mjs");
await provisionRTM();
