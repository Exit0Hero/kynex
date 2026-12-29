import type { Detailed } from "./api.ts";

/**
 * Where the detailed assessment goes next. Like the sign-up (lib/signup-flow.ts), a question is never skipped: a part
 * is finished only when every question in it has an answer.
 */
export type Where = "overview" | "end" | `break${number}` | (string & {});

/** The assessment has been begun: its first question is answered, or a whole part is. */
export const begun = (s: Detailed) => s.done || s.parts.some((p) => p.done) || s.answers[s.parts[0]!.ids[0]!] !== undefined;
export const doneCount = (s: Detailed) => s.parts.filter((p) => p.done).length;
/** The part to carry on with: the first that is not done. */
export const partNow = (s: Detailed) => s.parts.find((p) => !p.done) ?? null;
export const firstOpenIn = (s: Detailed, n: number): string => {
  const p = s.parts[n - 1]!;
  return p.ids.find((id) => s.answers[id] === undefined) ?? p.ids[0]!;
};
/** Where the page opens: the list of parts the first time, then straight at the next question. */
export const opensAt = (s: Detailed): Where => (s.done ? "end" : begun(s) ? firstOpenIn(s, partNow(s)!.n) : "overview");

/**
 * After the question `from`. `again`: its part was already finished, and the patient is looking through it or changing
 * an answer: then every question comes in order, and the list of parts after the last.
 */
export function forward(s: Detailed, from: string, again: boolean): Where {
  const p = s.parts.find((x) => x.ids.includes(from))!;
  const after = p.ids.slice(p.ids.indexOf(from) + 1);
  if (again) return after[0] ?? "overview";
  const next = after.find((id) => s.answers[id] === undefined) ?? p.ids.find((id) => s.answers[id] === undefined);
  if (next) return next;
  return s.done ? "end" : `break${p.n}`;
}

/** Back from the question `from`. */
export function backFrom(s: Detailed, from: string): Where {
  const p = s.parts.find((x) => x.ids.includes(from))!;
  return p.ids[p.ids.indexOf(from) - 1] ?? "overview";
}
