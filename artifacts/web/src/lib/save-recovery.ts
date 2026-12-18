// Same-tab recovery, keyed by the authenticated session and plan item. Never store video.
import type { RunOutput } from "../components/ExerciseRun.tsx";
export type Draft = { id: string; out: RunOutput; at: number };
const key = (session: string, item: string) => `kynex:pending:${session}:${item}`;
export function checkpoint(session: string, item: string, draft: Draft | null) {
  try {
    const k = key(session, item);
    if (!draft) sessionStorage.removeItem(k);
    else sessionStorage.setItem(k, JSON.stringify({
      ...draft, out: { ...draft.out, video: null,
        result: { ...draft.out.result, videoOnPhone: false, track: null } },
    }));
    return true;
  } catch { return false; }
}
export function recover(session: string, item: string): Draft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key(session,item)) ?? "null");
    if (!draft?.out?.result || typeof draft.id !== "string" || !Number.isFinite(draft.at)
      || Math.abs(Date.now()-draft.at)>86400000) return null;
    return draft;
  } catch { return null; }
}

export async function sendResult<T extends {status:number}>(send: () => Promise<T>) {
  let first: T | undefined;
  try { first = await send(); } catch { /* Connection interrupted, possibly after commit. */ }
  if (first && first.status < 500 && first.status !== 408) return first;
  return send();
}
