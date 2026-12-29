import { useQuery } from "@tanstack/react-query";

/**
 * The detailed assessment after sign-up (approved 26 Dec 2026): the app's calls to the Kynex server. The 22 questions,
 * their choices and their rules live on the server (artifacts/api-server/src/questionnaire/detailed.ts).
 */
export interface Own {
  other: string;
}
export const isOwn = (v: unknown): v is Own => typeof v === "object" && v !== null && typeof (v as Own).other === "string";

export interface DQ {
  id: string;
  part: number;
  prompt: string;
  kind: "number" | "one" | "many" | "goal";
  options: string[];
  none: string | null;
  /** "Something else" may be answered in the patient's own words. */
  other: boolean;
  safety: boolean;
  /** What the 12 already know about this ("Sitting"). */
  told: string[];
}
export interface Detailed {
  version: number;
  /** The sign-up is finished and nothing stops the patient from answering. */
  open: boolean;
  parts: { n: number; ids: string[]; done: boolean }[];
  questions: DQ[];
  answers: Record<string, unknown>;
  next: string | null;
  done: boolean;
  putOff: boolean;
  /** Seen at a centre, or looked after through the app only. */
  journey: "centre" | "app";
  age: number | null;
}
export interface HeardD {
  state: Detailed;
  heard: { keys: string[]; ack: string };
}

async function call<T>(path: string, method: "GET" | "POST" | "PUT", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/detailed${path}`, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error("Can't reach Kynex. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data;
}

export const DETAILED_KEY = ["detailed"] as const;
export const DETAILED_PATH = "/questionnaire/detailed";
export const fetchDetailed = () => call<Detailed>("", "GET");
export const saveDetailed = (id: string, value: unknown) => call<Detailed>(`/answers/${id}`, "PUT", { value });
/** `focus`: what Kynex has just asked. `labels`: its choices as they read on the screen. */
export const saidDetailed = (text: string, lang: "en" | "hi", focus?: string, labels?: Record<string, string>) => call<HeardD>("/said", "POST", { text, lang, focus, labels });
export const detailedLater = () => call<Detailed>("/later", "POST");
export const useDetailed = (enabled = true) => useQuery({ queryKey: DETAILED_KEY, queryFn: fetchDetailed, staleTime: 60_000, retry: 0, enabled });
