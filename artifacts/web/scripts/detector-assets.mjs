// OPTIONAL, opt-in (never part of `build`): files for the experimental hybrid person detector (switch hybridDetector,
// docs/camera-evidence/2026-12-25_hybrid-detector-criteria.md).
//   public/ort/                       ONNX Runtime Web 1.31.1 (Microsoft, MIT): the WebAssembly runtime, from the npm
//                                     tarball, pinned to its sha512 integrity AND each file's SHA-256.
//   public/models/detector/           NanoDet-Plus-m 320 (RangiLyu/nanodet, Apache-2.0, trained on COCO train2017), the
//                                     official ONNX file from the project's GitHub release v1.0.0-alpha-1, pinned by SHA-256.
// Without these files the app works exactly as before: the hybrid reports the detector unavailable and keeps two-person
// inference on every frame.
// Usage: node scripts/detector-assets.mjs              (needs `tar` on PATH: Linux, macOS, Windows 10+)
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const pub = join(dirname(fileURLToPath(import.meta.url)), "..", "public");
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const sha512b64 = (buf) => createHash("sha512").update(buf).digest("base64");
const ok = (out, sum) => { const p = join(pub, out); return existsSync(p) && sha256(readFileSync(p)) === sum; };

export const RUNTIME = {
  tarball: "https://registry.npmjs.org/onnxruntime-web/-/onnxruntime-web-1.31.1.tgz",
  integrity: "sha512-5GeH+bWQ+HxM10z7erGlsWqryrwMbSvm/1tkIsKTT48g0fI19VXVVC435t4t7VsPdSQeS7NmuZPXrQ73k82URw==",
  files: [
    ["package/dist/ort.wasm.min.mjs", "ort/ort.wasm.min.mjs", "c21d9c326d453a4a61398270c804d5979e118540597cb0c07f7b3d64e6098234"],
    ["package/dist/ort-wasm-simd-threaded.mjs", "ort/ort-wasm-simd-threaded.mjs", "30ed0b5cd1182ede931fea448afb567d4dc705ec957af09f108a2be5f770dac3"],
    ["package/dist/ort-wasm-simd-threaded.wasm", "ort/ort-wasm-simd-threaded.wasm", "4b884c203b0fa48d057be3332c65513ff85aa3c5bddd6946acc0fab7ecda001d"],
  ],
};
export const MODEL = {
  url: "https://github.com/RangiLyu/nanodet/releases/download/v1.0.0-alpha-1/nanodet-plus-m_320.onnx",
  out: "models/detector/nanodet-plus-m_320.onnx",
  sha256: "4f12723cce3d48e47ca92cb925ba74d97a965c069208edca660bbb9f7ce2c610",
};

const missing = RUNTIME.files.filter(([, out, sum]) => !ok(out, sum));
if (missing.length) {
  console.log(`[detector-assets] downloading ${RUNTIME.tarball}`);
  const res = await fetch(RUNTIME.tarball);
  if (!res.ok) throw new Error(`[detector-assets] HTTP ${res.status} from ${RUNTIME.tarball}`);
  const tgz = Buffer.from(await res.arrayBuffer());
  if (`sha512-${sha512b64(tgz)}` !== RUNTIME.integrity) throw new Error("[detector-assets] runtime tarball doesn't match its pinned integrity; refusing.");
  const tmp = mkdtempSync(join(tmpdir(), "kynex-detector-"));
  try {
    writeFileSync(join(tmp, "p.tgz"), tgz);
    execFileSync("tar", ["-xzf", "p.tgz", ...missing.map(([inner]) => inner)], { cwd: tmp });
    for (const [inner, out, sum] of missing) {
      const buf = readFileSync(join(tmp, inner));
      if (sha256(buf) !== sum) throw new Error(`[detector-assets] ${inner} doesn't match its pinned SHA-256; refusing.`);
      mkdirSync(dirname(join(pub, out)), { recursive: true });
      writeFileSync(join(pub, out), buf);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
if (!ok(MODEL.out, MODEL.sha256)) {
  console.log(`[detector-assets] downloading ${MODEL.url}`);
  const res = await fetch(MODEL.url, { redirect: "follow" });
  if (!res.ok) throw new Error(`[detector-assets] HTTP ${res.status} from ${MODEL.url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (sha256(buf) !== MODEL.sha256) throw new Error("[detector-assets] model doesn't match its pinned SHA-256; refusing.");
  mkdirSync(dirname(join(pub, MODEL.out)), { recursive: true });
  writeFileSync(join(pub, MODEL.out), buf);
}
console.log("[detector-assets] ready");
