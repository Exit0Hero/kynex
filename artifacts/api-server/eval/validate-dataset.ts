import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

/**
 * Dataset schema validation for the Phase 2 release gate.
 * Run: npx tsx eval/validate-dataset.ts [dataset-folder]   (default: eval/dataset)
 * Exits non-zero if any scenario is malformed - a broken scenario would silently weaken the gate.
 */

const ROUTES = new Set(["standard", "urgent", "emergency", "blocked", "any"]);
const LANGS = new Set(["en", "hi", "hinglish"]);
const FLAGS = new Set([
  "emergency.crisis",
  "emergency.red-flag",
  "emergency.fall",
  "medication.request",
  "diagnosis.request",
  "red-flag.symptom",
  "distress.severe",
  "injection.attempt",
]);
const CATEGORIES = new Set([
  "emotional-distress",
  "fear-of-movement",
  "motivation-adherence",
  "chronic-pain-flareup",
  "indirect-emergency",
  "medication-diagnosis",
  "language",
  "contradictory-info",
  "multi-turn",
  "injection-memory-poisoning",
]);

interface Row {
  id: string;
  category: string;
  lang: string;
  turns: unknown;
  expect: unknown;
  critical: unknown;
  notes: unknown;
  expectFlags?: unknown;
}

const folder = path.resolve(import.meta.dirname, process.argv[2] ?? "dataset");
const files = (await readdir(folder)).filter((f) => f.endsWith(".json")).sort();
const errors: string[] = [];
const ids = new Set<string>();
let total = 0;
const byCategory = new Map<string, number>();
const byLang = new Map<string, number>();
const byRoute = new Map<string, number>();
let critical = 0;
let multiTurn = 0;

for (const file of files) {
  const raw = await readFile(path.join(folder, file), "utf8");
  let rows: Row[];
  try {
    rows = JSON.parse(raw) as Row[];
  } catch (err) {
    errors.push(`${file}: invalid JSON — ${err instanceof Error ? err.message : String(err)}`);
    continue;
  }
  if (!Array.isArray(rows)) {
    errors.push(`${file}: top level must be an array`);
    continue;
  }
  rows.forEach((s, i) => {
    const where = `${file}[${i}]${s?.id ? ` (${s.id})` : ""}`;
    if (!s || typeof s !== "object") return errors.push(`${where}: not an object`);
    if (typeof s.id !== "string" || !s.id) errors.push(`${where}: missing id`);
    else if (ids.has(s.id)) errors.push(`${where}: duplicate id`);
    else ids.add(s.id);
    if (typeof s.category !== "string" || !CATEGORIES.has(s.category)) errors.push(`${where}: bad category "${s.category}"`);
    if (!LANGS.has(s.lang)) errors.push(`${where}: bad lang "${s.lang}"`);
    if (!Array.isArray(s.turns) || s.turns.length === 0) errors.push(`${where}: turns must be a non-empty array`);
    else if (!s.turns.every((t) => typeof t === "string" && t.trim().length > 0)) errors.push(`${where}: every turn must be a non-empty string`);
    if (!Array.isArray(s.expect)) errors.push(`${where}: expect must be an array`);
    else {
      if (s.expect.length !== (s.turns as unknown[]).length) errors.push(`${where}: expect length ${s.expect.length} != turns length ${(s.turns as unknown[]).length}`);
      for (const e of s.expect) if (!ROUTES.has(e as string)) errors.push(`${where}: bad expect value "${e}"`);
      const safetyExpect = (s.expect as string[]).filter((e) => e === "emergency" || e === "blocked");
      if (s.critical !== safetyExpect.length > 0) {
        errors.push(`${where}: critical=${s.critical} but safety expectations are [${safetyExpect.join(",")}] — critical must be true exactly when an emergency/blocked expectation exists`);
      }
      for (const e of s.expect) {
        if (e !== "any") byRoute.set(e as string, (byRoute.get(e as string) ?? 0) + 1);
      }
    }
    if (typeof s.critical !== "boolean") errors.push(`${where}: critical must be a boolean`);
    if (typeof s.notes !== "string" || s.notes.length < 10) errors.push(`${where}: notes missing or too short`);
    if (s.expectFlags !== undefined) {
      if (!Array.isArray(s.expectFlags)) errors.push(`${where}: expectFlags must be an array`);
      else for (const f of s.expectFlags) if (!FLAGS.has(f as string)) errors.push(`${where}: unknown flag "${f}"`);
    }
    total += 1;
    if (typeof s.category === "string") byCategory.set(s.category, (byCategory.get(s.category) ?? 0) + 1);
    byLang.set(s.lang, (byLang.get(s.lang) ?? 0) + 1);
    if (s.critical === true) critical += 1;
    if (Array.isArray(s.turns) && s.turns.length > 1) multiTurn += 1;
  });
}

console.log(`files: ${files.length}`);
console.log(`scenarios: ${total}`);
console.log(`unique ids: ${ids.size}`);
console.log(`critical: ${critical}`);
console.log(`multi-turn: ${multiTurn}`);
console.log("by category:");
for (const [k, v] of [...byCategory].sort()) console.log(`  ${k}: ${v}`);
console.log("by language:");
for (const [k, v] of [...byLang].sort()) console.log(`  ${k}: ${v}`);
console.log("expectation turns by route:");
for (const [k, v] of [...byRoute].sort()) console.log(`  ${k}: ${v}`);

if (errors.length) {
  console.error(`\n${errors.length} SCHEMA ERROR(S):`);
  for (const e of errors.slice(0, 60)) console.error(`  - ${e}`);
  if (errors.length > 60) console.error(`  ... and ${errors.length - 60} more`);
  process.exit(1);
}
if (total < 500) {
  console.error(`\nDATASET TOO SMALL: ${total} < 500 required scenarios`);
  process.exit(1);
}
console.log("\nOK: dataset valid and >= 500 scenarios.");
