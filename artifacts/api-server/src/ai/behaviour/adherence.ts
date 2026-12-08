import { adherence, adherencePercent, plannedOn } from "../../care/insights.ts";
import { addDays, today } from "../../care/time.ts";
import type { PlanDto } from "../../care/plans.ts";
import type { BehaviourInsight } from "../types.ts";

/**
 * Behavioural intelligence: reads consistency from the records, works out *possible* reasons
 * for missed sessions, and offers milestones worth celebrating.
 *
 * Two rules run through everything here:
 * 1. Ask, never assume. Every barrier is a hypothesis with its evidence attached and a question
 *    to confirm it with the patient — nothing is asserted as the cause.
 * 2. No guilt, no coercion. Copy is neutral and opt-out friendly; there are no streak threats.
 */

export interface BehaviourInput {
  plan: PlanDto | null;
  /** Sessions in the look-back window (same shape as the insights module uses). */
  sessions: { day: string; status: string }[];
  /** Patient feedback per day: quick tags plus an optional note (M5c). */
  feedback: { day: string; tags: string[]; note: string | null }[];
  /** Pain pairs recorded in sessions, oldest first. */
  pain: { day: string; before: number | null; after: number | null }[];
  /** All sessions ever, for lifetime milestones. */
  totalSessions: number;
}

const BARRIER_LABELS: Record<string, string> = {
  pain: "Pain",
  time: "Time",
  understanding: "Understanding the exercises",
  difficulty: "Exercise difficulty",
  improvement: "Perceived lack of improvement",
  technical: "Technical difficulties",
  personal: "Personal circumstances",
};

const ASKS: Record<string, string> = {
  pain: "Was pain the main thing that made a session hard to do?",
  time: "Did time or a busy schedule get in the way?",
  understanding: "Would it help if I explained one of the exercises differently?",
  difficulty: "Was it the number of reps, or the movement itself, that felt too hard?",
  improvement: "Have you been wondering whether the exercises are helping?",
  technical: "Did the camera have trouble seeing you — light or phone position?",
  personal: "Is something going on that makes the exercises hard to fit in right now?",
};

const NOTE_BARRIERS: { code: string; pattern: RegExp }[] = [
  { code: "time", pattern: /\b(busy|no time|time (didn'?t|wasn'?t|isn'?t)|work|office|travel(ling|ing)?|travelling)\b/i },
  { code: "personal", pattern: /\b(family|married|function|festival|hospital|sick|ill|guest|guests)\b/i },
  { code: "understanding", pattern: /\b(confus\w+|didn'?t understand|unclear|don'?t know how|not sure how)\b/i },
  { code: "improvement", pattern: /\b(not working|no difference|no change|hasn'?t helped|same as before)\b/i },
  { code: "technical", pattern: /\b(camera|app (crash|freez|hang)|not (seen|counted)|didn'?t count|phone (fell|slipped))\b/i },
];

/** Does this session count as done (same rule the insights module uses)? */
const counts = (s: { status: string }) => s.status === "completed" || s.status === "stopped";

export function analyseBehaviour(input: BehaviourInput): BehaviourInsight {
  const t = today();
  // -14..t so adherencePercent's own filter (day < today, day >= today-14) sees the full
  // 14 days the UI and the prompt both claim.
  const days = adherence(input.plan, input.sessions, addDays(t, -14), t);
  const plannedToday = plannedOn(input.plan, t);
  const doneToday = input.sessions.filter((s) => s.day === t && counts(s)).length;

  // Missed days: a scheduled day, fully missed, in the last 7 (today is not over yet).
  const missedRecentDays = days
    .filter((d) => d.day < t && d.day >= addDays(t, -6) && d.planned > 0 && d.done === 0)
    .map((d) => d.day);

  // Streak over *scheduled* days: unscheduled days don't break it, a missed scheduled day does.
  let currentStreakDays = 0;
  for (let i = 0; i < 30; i++) {
    const day = addDays(t, -i);
    const d = days.find((x) => x.day === day);
    const planned = d?.planned ?? (input.plan ? plannedOn(input.plan, day) : 0);
    const done = d?.done ?? 0;
    if (planned === 0) continue;
    if (done > 0) currentStreakDays += 1;
    else if (i > 0) break; // today may simply not be done yet
  }

  const possibleBarriers = detectBarriers(input, days);
  const milestones = detectMilestones(input, days);

  return {
    adherencePercent: adherencePercent(days),
    plannedToday,
    doneToday,
    currentStreakDays,
    missedRecentDays,
    possibleBarriers,
    milestones,
  };
}

function detectBarriers(input: BehaviourInput, days: { day: string; planned: number; done: number }[]) {
  const found = new Map<string, string[]>();
  const add = (code: string, evidence: string) => {
    const list = found.get(code) ?? [];
    if (list.length < 3) list.push(evidence);
    found.set(code, list);
  };

  // The patient's own feedback tags are the strongest signal.
  for (const f of input.feedback) {
    for (const tag of f.tags) {
      if (tag === "hurt") add("pain", `Said an exercise "hurt" on ${f.day}`);
      if (tag === "too-hard") add("difficulty", `Said an exercise was "too hard" on ${f.day}`);
      if (tag === "unclear") add("understanding", `Marked an exercise "unclear" on ${f.day}`);
      if (tag === "not-seen" || tag === "not-counted") add("technical", `Camera "not seen / not counted" on ${f.day}`);
      if (tag === "too-easy") add("difficulty", `Said an exercise was "too easy" on ${f.day}`);
    }
    if (f.note) for (const n of NOTE_BARRIERS) if (n.pattern.test(f.note)) add(n.code, `Wrote "${f.note.slice(0, 60)}" on ${f.day}`);
  }

  // Pain going up is evidence for a pain barrier (evidence only — not a conclusion).
  const painPoints = input.pain.filter((p) => p.before !== null || p.after !== null);
  const last = painPoints[painPoints.length - 1];
  if (last) {
    const before = last.before ?? last.after!;
    const after = last.after ?? last.before!;
    if (after >= before + 2) add("pain", `Pain rose ${before} → ${after} on ${last.day}`);
  }

  // Fully missed scheduled days, with no stated reason yet: ask rather than guess.
  for (const d of days.filter((x) => x.day < today() && x.planned > 0 && x.done === 0).slice(-3)) {
    add("personal", `No session on ${d.day} (one was planned)`);
  }

  // Only barriers with actual evidence; each carries the question that would confirm it.
  return [...found.entries()]
    .map(([code, evidence]) => ({ code, label: BARRIER_LABELS[code] ?? code, evidence, ask: ASKS[code] ?? "" }))
    .filter((b) => b.evidence.length > 0)
    .slice(0, 4);
}

function detectMilestones(input: BehaviourInput, days: { day: string; planned: number; done: number }[]): { code: string; text: string }[] {
  const out: { code: string; text: string }[] = [];

  if (input.totalSessions >= 1) out.push({ code: "first-session", text: "You've completed your first session — the hardest step is behind you." });
  if (input.totalSessions >= 5) out.push({ code: "five-sessions", text: `${input.totalSessions} sessions completed. Consistency like this is what rehabilitation is built on.` });
  if (input.totalSessions >= 20) out.push({ code: "twenty-sessions", text: `${input.totalSessions} sessions completed — a substantial body of work.` });

  const pct = adherencePercent(days);
  if (pct !== null && pct >= 80) out.push({ code: "strong-week", text: `${pct}% of your planned sessions in the last 14 days.` });

  const painPoints = input.pain.filter((p) => p.before !== null && p.after !== null);
  if (painPoints.length >= 3) {
    const first = painPoints[0]!.after!;
    const lastP = painPoints[painPoints.length - 1]!.after!;
    if (first - lastP >= 2) out.push({ code: "pain-down", text: `Reported post-session pain has come down from ${first} to ${lastP} across your recent sessions.` });
  }

  return out.slice(0, 4);
}
