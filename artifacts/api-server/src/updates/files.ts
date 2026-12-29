import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * What is new in each version: one small file per version in artifacts/api-server/updates, written in English and
 * everyday Hinglish and read by the project head BEFORE it is published (docs/NOTIFICATIONS.md, "App updates").
 * No file, or a file that is not marked as approved: no pop-up and no notification for that version.
 *
 * Also used by vite.config.ts (which version a page belongs to) and scripts/add-update.mjs, so: Node's own modules only.
 */
export const UPDATE_ICONS = ["file", "list", "level", "users", "eye", "pin", "cal", "bell", "play", "chat", "heart", "mic", "target", "chart"] as const;
export type UpdateIcon = (typeof UPDATE_ICONS)[number];
export interface UpdatePoint {
  icon: UpdateIcon;
  en: string;
  hi: string;
}
export interface AppUpdate {
  version: string;
  points: UpdatePoint[];
}

/** "2026-12-29", and "2026-12-29-2" for a second one that day (up to 9). Written so that plain text order is the right order. */
const VERSION = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(-[2-9])?$/;
export const isVersion = (v: unknown): v is string => typeof v === "string" && VERSION.test(v);
const LONGEST = 60;

/** Everything wrong with one file, in plain words. Empty: it is fine. `name` is the file's name without .json. */
export function problemsWith(name: string, data: unknown): string[] {
  if (!isVersion(name)) return [`the file name must be a date such as 2026-12-29.json, or 2026-12-29-2.json for a second one that day`];
  if (typeof data !== "object" || data === null || Array.isArray(data)) return ["it is not a list of points"];
  const { version, approved, points, ...rest } = data as Record<string, unknown>;
  const wrong: string[] = [];
  if (Object.keys(rest).length) wrong.push(`unknown: ${Object.keys(rest).join(", ")}`);
  if (version !== name) wrong.push(`"version" must be the same as the file name, ${name}`);
  if (typeof approved !== "boolean") wrong.push(`"approved" must be true (the project head has read the points) or false`);
  if (!Array.isArray(points) || points.length < 3 || points.length > 5) return [...wrong, "there must be 3 to 5 points"];
  points.forEach((p: unknown, i) => {
    const at = `point ${i + 1}`;
    if (typeof p !== "object" || p === null) return void wrong.push(`${at} is empty`);
    const { icon, en, hi, ...more } = p as Record<string, unknown>;
    if (Object.keys(more).length) wrong.push(`${at}: unknown: ${Object.keys(more).join(", ")}`);
    if (!UPDATE_ICONS.includes(icon as UpdateIcon)) wrong.push(`${at}: the icon must be one of ${UPDATE_ICONS.join(", ")}`);
    for (const [lang, line] of [["English", en], ["Hindi", hi]] as const) {
      if (typeof line !== "string" || !line.trim()) wrong.push(`${at}: the ${lang} line is missing`);
      else {
        if (line !== line.trim()) wrong.push(`${at}: the ${lang} line has a space at the start or the end`);
        if ([...line].length > LONGEST) wrong.push(`${at}: the ${lang} line has ${[...line].length} letters, at most ${LONGEST}`);
        if (/[.।]\s*$/.test(line)) wrong.push(`${at}: the ${lang} line needs no full stop`);
        // Prices may only reach people who turned Offers on.
        if (/₹|\bRs\b|\brupees?\b|रुपए|रुपये|%/i.test(line)) wrong.push(`${at}: no prices in the ${lang} line`);
      }
    }
    if (typeof hi === "string" && hi.trim() && !/[ऀ-ॿ]/.test(hi)) wrong.push(`${at}: the Hindi line is not in Hindi letters`);
  });
  return wrong;
}

/** The approved versions in this folder, newest first. A file with a mistake is left out and named, never a reason to stop. */
export function readUpdates(folder: string, complain: (line: string) => void = () => {}): AppUpdate[] {
  if (!existsSync(folder)) return [];
  const found: AppUpdate[] = [];
  for (const file of readdirSync(folder)) {
    if (!file.endsWith(".json")) continue;
    const name = file.slice(0, -5);
    try {
      const data = JSON.parse(readFileSync(path.join(folder, file), "utf8")) as AppUpdate & { approved: boolean };
      const wrong = problemsWith(name, data);
      if (wrong.length) complain(`App update ${file} is left out: ${wrong.join("; ")}.`);
      else if (data.approved) found.push({ version: data.version, points: data.points });
    } catch {
      complain(`App update ${file} is left out: it cannot be read.`);
    }
  }
  return found.sort((a, b) => (a.version < b.version ? 1 : -1));
}
