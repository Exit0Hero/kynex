import type { SessionRow } from "@kynex/api-client-react";

/** Completed sessions only (not ones stopped at the check-in), oldest first. */
export function doneSessions(rows: SessionRow[]): SessionRow[] {
  return rows.filter((s) => s.status !== "red-flag").sort((a, b) => a.startedAt.localeCompare(b.startedAt));
}

function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Days in a row, ending today or yesterday, with at least one session. */
export function streakDays(rows: SessionRow[]): number {
  const days = new Set(doneSessions(rows).map((s) => dayKey(s.startedAt)));
  const d = new Date();
  if (!days.has(dayKey(d.toISOString()))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d.toISOString()))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/** Pain scores given before each session, oldest first. */
export function painSeries(rows: SessionRow[]): number[] {
  return doneSessions(rows)
    .map((s) => s.painBefore)
    .filter((p): p is number => typeof p === "number");
}

/** Life Goal stages, worked out from real progress. */
export function goalStages(rows: SessionRow[]) {
  const done = doneSessions(rows);
  const pain = painSeries(rows);
  const latest = pain[pain.length - 1];
  return [
    { label: "First session done", done: done.length >= 1 },
    { label: "5 sessions done", done: done.length >= 5 },
    { label: "Pain below 5", done: latest !== undefined && latest < 5 },
    { label: "20 sessions done", done: done.length >= 20 },
    { label: "Your goal", done: false },
  ];
}

/** The stage names in Hindi (the label above stays English: it is also the stage's key). */
export const STAGE_HI: Record<string, string> = {
  "First session done": "पहला सेशन पूरा",
  "5 sessions done": "5 सेशन पूरे",
  "Pain below 5": "दर्द 5 से कम",
  "20 sessions done": "20 सेशन पूरे",
  "Your goal": "आपका लक्ष्य",
};

/** V2 3D body render for an exercise region. */
export function bodyArt(region: string): string {
  const map: Record<string, string> = {
    spine: "lowback",
    core: "core",
    knee: "knee",
    hip: "glutes",
    shoulder: "shoulder",
    neck: "neck",
    elbow: "front",
    ankle: "side",
    balance: "side",
  };
  return `/art/${map[region] ?? "front"}.webp`;
}
