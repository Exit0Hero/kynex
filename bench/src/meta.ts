import { execSync } from "node:child_process";

/** What produced the numbers. Every report row carries one; results without it are not comparable. */
export type EvidenceTier = "SYNTHETIC" | "RECORDED_REFERENCE" | "RECORDED_NO_REFERENCE" | "PHYSICAL";

export interface RunMeta {
  /** git commit of the code that ran (with "+dirty" when the tree had changes). */
  commit: string;
  evidence: EvidenceTier;
  device: string;
  browser: string;
  model: string;
  /** e.g. "mediapipe-gpu", "mediapipe-cpu", "worker-gpu", "none (synthetic)". */
  backend: string;
  /** Camera width x height, or "n/a". */
  resolution: string;
  engine: "original" | "experimental";
  /** Camera feature switches (camera-switches.ts) or the pipeline's own settings. */
  switches: Record<string, unknown>;
  /** Filter / pipeline label under test. */
  pipeline: string;
  dataset: string;
  seed?: number;
  createdAt: string;
  notes?: string;
}

export function gitCommit(cwd = process.cwd()): string {
  try {
    const head = execSync("git rev-parse --short HEAD", { cwd, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    const dirty = execSync("git status --porcelain", { cwd, stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    return dirty ? `${head}+dirty` : head;
  } catch {
    return "unknown";
  }
}

export function nodeMeta(partial: Partial<RunMeta> & Pick<RunMeta, "pipeline" | "dataset">): RunMeta {
  return {
    commit: gitCommit(),
    evidence: "SYNTHETIC",
    device: `${process.platform}-${process.arch}`,
    browser: `node ${process.version}`,
    model: "none (synthetic landmarks)",
    backend: "none (synthetic)",
    resolution: "n/a",
    engine: "experimental",
    switches: {},
    createdAt: new Date().toISOString(),
    ...partial,
  };
}
