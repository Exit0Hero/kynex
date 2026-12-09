import type { Language } from "../types.ts";
import type { MemoryCandidate } from "./store.ts";

/**
 * Rule-based memory extraction from a patient message. Everything extracted is
 * `patient-stated` — the extraction layer never promotes a patient's words to clinical fact.
 *
 * Deliberately conservative: it stores only clear, high-value statements (preferences, goals,
 * concerns, barriers, pain scores) rather than trying to remember everything said.
 */

interface Pattern {
  layer: MemoryCandidate["layer"];
  kind: string;
  pattern: RegExp;
  key?: string;
  text: (m: RegExpMatchArray) => string;
  detail?: (m: RegExpMatchArray) => Record<string, unknown>;
}

const PATTERNS: Pattern[] = [
  {
    layer: "preference",
    kind: "preference.language",
    key: "language",
    pattern: /\b(speak (me )?(in )?hindi|reply in hindi|hindi me (baat|karo)|हिंदी में|हिन्दी में)\b/i,
    text: () => "Prefers to chat in Hindi.",
    detail: () => ({ value: "hi" }),
  },
  {
    layer: "preference",
    kind: "preference.language",
    key: "language",
    pattern: /\b(speak (in )?english|reply in english|english me hi)\b/i,
    text: () => "Prefers to chat in English.",
    detail: () => ({ value: "en" }),
  },
  {
    layer: "preference",
    kind: "preference.reminder",
    key: "reminder",
    pattern: /\b(don'?t remind me|stop reminding me|no more reminders|remind me (only )?(in the morning|at night|in the evening|after work))\b/i,
    text: (m) => `Reminder preference: "${m[0]!.slice(0, 80)}".`,
  },
  {
    layer: "episodic",
    kind: "goal",
    key: "goal",
    pattern: /\b(my goal is|i want to|i'?m hoping to|hoping to|want to be able to|i would like to be able to)\b([^.!?\n]{5,120})/i,
    text: (m) => `Goal stated: "${(m[1]! + m[2]!).trim().slice(0, 140)}".`,
  },
  {
    layer: "episodic",
    kind: "concern",
    // "about"/"that" are optional: patients say "I'm worried the pain gets worse", not only
    // "worried about the pain" — the natural phrasing must be remembered too.
    pattern: /\b(i'?m (worried|concerned|scared|afraid)(?: about| that)?|worried that|concerned that|scared that)\b([^.!?\n]{5,140})/i,
    // Groups: 1 = the lead-in phrase, 2 = the inner (worried|…) alternative, 3 = the rest —
    // m[2] is the word "worried" itself, so the text must come from m[3].
    text: (m) => `Concern raised: "${(m[1]! + m[3]!).trim().slice(0, 160)}".`,
  },
  {
    layer: "timeline",
    kind: "pain.report",
    pattern: /\bpain (?:is |was )?(?:a )?(\d{1,2})(?:\s*\/\s*10|\s*out of 10)?\b|\b(\d{1,2})\s*out of 10\b/,
    text: (m) => `Reported pain ${m[1] ?? m[2]}/10.`,
    detail: (m) => ({ score: Number(m[1] ?? m[2]) }),
  },
  { layer: "episodic", kind: "barrier.time", pattern: /\b(no time|didn'?t have time|too busy|time was tight|couldn'?t find time)\b/i, text: (m) => `Possible barrier (patient-stated): ${m[0]!.toLowerCase()}.` },
  { layer: "episodic", kind: "barrier.difficulty", pattern: /\b(too hard|too difficult|too easy|can'?t do (it|this) anymore|couldn'?t do (it|this))\b/i, text: (m) => `Possible barrier (patient-stated): ${m[0]!.toLowerCase()}.` },
  { layer: "episodic", kind: "barrier.understanding", pattern: /\b(didn'?t understand|it'?s confusing|it is confusing|unclear|don'?t know how to do)\b/i, text: (m) => `Possible barrier (patient-stated): ${m[0]!.toLowerCase()}.` },
  { layer: "episodic", kind: "barrier.technical", pattern: /\b(camera (didn'?t|wasn'?t|not|couldn'?t)|app (crashed|froze|hung|isn'?t working)|didn'?t count|not counted|phone (fell|slipped))\b/i, text: (m) => `Possible barrier (patient-stated): ${m[0]!.toLowerCase()}.` },
  { layer: "episodic", kind: "barrier.improvement", pattern: /\b(not improving|no improvement|isn'?t helping|not helping|no difference|hasn'?t helped)\b/i, text: (m) => `Possible barrier (patient-stated): ${m[0]!.toLowerCase()}.` },
  { layer: "episodic", kind: "barrier.personal", pattern: /\b(traveling|travelling|visiting family|family (event|function|function)|in the hospital|was ill)\b/i, text: (m) => `Possible barrier (patient-stated): ${m[0]!.toLowerCase()}.` },
];

/** Extract memory candidates from one patient message. Pure: same text, same candidates. */
export function extractMemories(message: string, at: Date, sourceId: string): MemoryCandidate[] {
  const text = message.slice(0, 4000);
  const out: MemoryCandidate[] = [];
  const seen = new Set<string>();
  for (const p of PATTERNS) {
    const m = text.match(p.pattern);
    if (!m) continue;
    const dedupe = `${p.layer}/${p.kind}/${p.key ?? m[0]!.toLowerCase()}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    out.push({
      layer: p.layer,
      kind: p.kind,
      text: p.text(m),
      detail: p.detail ? p.detail(m) : {},
      source: "patient-message",
      sourceId,
      verification: "patient-stated",
      occurredAt: at,
      ...(p.key ? { key: p.key } : {}),
    });
  }
  return out.slice(0, 5);
}

/** The patient's preferred language from memory, falling back to their profile value. */
export function languageFromMemory(value: unknown): Language | null {
  return value === "hi" || value === "en" ? value : null;
}
