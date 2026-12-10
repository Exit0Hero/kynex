/**
 * Phase 7 (P7.2, P7.13): what the browser can accelerate, and the experimental diagnostics report a tester downloads
 * from the Movement Lab (no remote DevTools needed). Privacy: no raw user-agent string (it carries the phone model on
 * Android), no GPU renderer string (fingerprinting), no account or location data. The tester may type a free-text
 * device label (e.g. "owner's Android phone") that is stored only in the downloaded file.
 */
import type { ProfileSnapshot } from "./profiler.ts";

export interface Capabilities {
  webgl2: boolean;
  /** WebGL backed by a software rasteriser (SwiftShader / llvmpipe): GPU paths run but are not hardware-accelerated. */
  webglSoftware: boolean | null;
  webgpu: "available" | "no-adapter" | "unsupported";
  offscreenCanvas: boolean;
  offscreenWebgl2: boolean;
  requestVideoFrameCallback: boolean;
  videoFrame: boolean;
  createImageBitmap: boolean;
  wasmSimd: boolean;
  crossOriginIsolated: boolean;
  hardwareConcurrency: number | null;
  deviceMemoryGB: number | null;
  jsHeapLimitMB: number | null;
  longTaskTiming: boolean;
  fullscreen: boolean;
  storage: { usageMB: number; quotaMB: number } | null;
}

const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);

export async function detectCapabilities(): Promise<Capabilities> {
  const g = globalThis as unknown as { navigator?: Navigator & { gpu?: { requestAdapter(): Promise<unknown> }; deviceMemory?: number }; document?: Document };
  let webgl2 = false, webglSoftware: boolean | null = null;
  try {
    const c = g.document?.createElement("canvas");
    const gl = c?.getContext("webgl2") as WebGL2RenderingContext | null | undefined;
    if (gl) {
      webgl2 = true;
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : "";
      webglSoftware = r ? /swiftshader|llvmpipe|software|basic render/i.test(r) : null; // only the classification is kept
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
  } catch { /* no WebGL */ }
  let webgpu: Capabilities["webgpu"] = "unsupported";
  try { if (g.navigator?.gpu) webgpu = (await Promise.race([g.navigator.gpu.requestAdapter(), new Promise((r) => setTimeout(() => r(null), 1500))])) ? "available" : "no-adapter"; } catch { webgpu = "no-adapter"; }
  let offscreenWebgl2 = false;
  try { offscreenWebgl2 = typeof OffscreenCanvas !== "undefined" && !!new OffscreenCanvas(1, 1).getContext("webgl2"); } catch { /* none */ }
  let storage: Capabilities["storage"] = null;
  try { const e = await g.navigator?.storage?.estimate?.(); if (e && e.usage !== undefined && e.quota !== undefined) storage = { usageMB: Math.round(e.usage / 1048576), quotaMB: Math.round(e.quota / 1048576) }; } catch { /* none */ }
  const mem = (performance as unknown as { memory?: { jsHeapSizeLimit: number } }).memory;
  return {
    webgl2, webglSoftware, webgpu,
    offscreenCanvas: typeof OffscreenCanvas !== "undefined", offscreenWebgl2,
    requestVideoFrameCallback: typeof HTMLVideoElement !== "undefined" && "requestVideoFrameCallback" in HTMLVideoElement.prototype,
    videoFrame: typeof VideoFrame !== "undefined",
    createImageBitmap: typeof createImageBitmap === "function",
    wasmSimd: (() => { try { return WebAssembly.validate(SIMD_PROBE); } catch { return false; } })(),
    crossOriginIsolated: !!(globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated,
    hardwareConcurrency: g.navigator?.hardwareConcurrency ?? null,
    deviceMemoryGB: g.navigator?.deviceMemory ?? null,
    jsHeapLimitMB: mem ? Math.round(mem.jsHeapSizeLimit / 1048576) : null,
    longTaskTiming: typeof PerformanceObserver !== "undefined" && !!PerformanceObserver.supportedEntryTypes?.includes("longtask"),
    fullscreen: !!g.document?.fullscreenEnabled,
    storage,
  };
}

/** Coarse, non-identifying browser description (brand + major version, platform, mobile flag, screen class). */
export function browserInfo() {
  const n = globalThis.navigator as (Navigator & { userAgentData?: { brands: { brand: string; version: string }[]; mobile: boolean; platform: string } }) | undefined;
  const ua = n?.userAgentData;
  const chrome = /Chrome\/(\d+)/.exec(n?.userAgent ?? "")?.[1] ?? null;
  return {
    brands: ua?.brands?.filter((b) => !/not.?a.?brand/i.test(b.brand)).map((b) => `${b.brand} ${b.version}`) ?? (chrome ? [`Chrome ${chrome}`] : []),
    platform: ua?.platform ?? null,
    mobile: ua?.mobile ?? null,
    screen: typeof screen !== "undefined" ? { cssWidth: screen.width, cssHeight: screen.height, dpr: globalThis.devicePixelRatio ?? 1, orientation: screen.orientation?.type ?? null } : null,
  };
}

export interface ConfigChange { t: number; what: string; detail?: string }
export interface DiagnosticsInput {
  appBuild: string;
  deviceLabel: string;
  capabilities: Capabilities | null;
  sessionMs: number;
  profile: ProfileSnapshot;
  models: unknown;
  tier: unknown;
  configLog: ConfigChange[];
  availability: Record<string, number>;
  counts: unknown;
  mode: string;
  verification: boolean;
  benchmarks?: unknown;
}
export const DIAGNOSTICS_FORMAT = "kynex-lab-diagnostics/1";

export function buildDiagnostics(d: DiagnosticsInput) {
  const fps = d.profile.stages["lab.frameIntervalMs"];
  return {
    format: DIAGNOSTICS_FORMAT,
    createdAt: new Date().toISOString(),
    appBuild: d.appBuild,
    deviceLabel: d.deviceLabel || null,
    browser: browserInfo(),
    capabilities: d.capabilities,
    sessionDurationS: Math.round(d.sessionMs / 100) / 10,
    mode: d.mode,
    verification: d.verification,
    tier: d.tier,
    fps: fps ? { median: Math.round((1000 / fps.med) * 10) / 10, p10: Math.round((1000 / fps.p90) * 10) / 10, p1: Math.round((1000 / fps.p99) * 10) / 10, intervalsMs: fps } : null,
    stages: d.profile.stages,
    counters: d.profile.counters,
    availability: d.availability,
    landmarkCounts: d.counts,
    models: d.models,
    longTasks: d.profile.longTasks,
    heap: d.profile.heap,
    configChanges: d.configLog,
    benchmarks: d.benchmarks ?? null,
    note: "Experimental development diagnostics. Not a medical measurement. Contains no video, no landmarks and no account data.",
  };
}
