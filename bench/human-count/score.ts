// Human counts against each other, then any number of apps against the human counts (31 Dec 2026). Numbers and clip names only.
//   node bench/human-count/score.ts <counter A.tsv> <counter B.tsv> [agreed.tsv|-] [app name=<results.tsv> ...]
// Counter files come from bench/human-count/index.html. agreed.tsv: clip \t count, written by a third person for clips where A and B differ.
// App results: clip \t count [\t seconds until ready \t delay ms]. A clip with no app result is a failure to start: it counts as 0, never left out.
// Only clips both people could count and agreed on (or a third person settled) become the reference; the rest are listed, not guessed.
import { readFileSync } from "node:fs";
export type Counts = Map<string, { n: number | null; extra: (number | null)[] }>;
export const parse = (text: string): Counts => new Map(text.split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("#")).map((l) => { const c = l.split("\t"), num = (v?: string) => (v === undefined || v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v)); return [c[0]!.trim(), { n: num(c[1]), extra: [num(c[2]), num(c[3])] }]; }));
export function reference(a: Counts, b: Counts, settled: Counts): { ref: Map<string, number>; open: string[]; same: number; both: number } {
  const ref = new Map<string, number>(), open: string[] = []; let same = 0, both = 0;
  for (const id of new Set([...a.keys(), ...b.keys()])) { const x = a.get(id)?.n ?? null, y = b.get(id)?.n ?? null, s = settled.get(id)?.n ?? null;
    if (x !== null && y !== null) { both++; if (x === y) same++; }
    if (x !== null && x === y) ref.set(id, x); else if (s !== null) ref.set(id, s); else open.push(id); }
  return { ref, open, same, both };
}
export function score(ref: Map<string, number>, app: Counts) { let exact = 0, missed = 0, invented = 0, noResult = 0;
  for (const [id, n] of ref) { const got = app.get(id)?.n ?? null; if (got === null) noResult++; const d = (got ?? 0) - n; if (!d && got !== null) exact++; missed += Math.max(0, -d); invented += Math.max(0, d); }
  return { clips: ref.size, exact, missed, invented, noResult }; }
const median = (x: number[]) => (x.length ? [...x].sort((p, q) => p - q)[Math.floor(x.length / 2)]! : null);
if (import.meta.filename === process.argv[1]) {
  const [pa, pb, ps, ...apps] = process.argv.slice(2); if (!pa || !pb) { console.error("usage: score.ts <A.tsv> <B.tsv> [agreed.tsv|-] [name=<results.tsv> ...]"); process.exit(2); }
  const read = (p: string) => parse(readFileSync(p, "utf8")), r = reference(read(pa), read(pb), ps && ps !== "-" ? read(ps) : new Map());
  console.log(`# Counting against people\n\nBoth people counted ${r.both} clips and agreed on ${r.same}. Reference: ${r.ref.size} clips, ${[...r.ref.values()].reduce((p, q) => p + q, 0)} movements.${r.open.length ? ` Not settled, left out: ${r.open.join(", ")}.` : ""}`);
  if (apps.length) console.log("\n| App | Clips exact | Missed | Invented | No result | Seconds until ready, middle | Delay ms, middle |\n|---|---|---|---|---|---|---|");
  for (const s of apps) { const i = s.indexOf("="), app = read(s.slice(i + 1)), q = score(r.ref, app), ex = (k: number) => median([...r.ref.keys()].flatMap((id) => app.get(id)?.extra[k] ?? [])) ?? "-"; console.log(`| ${s.slice(0, i)} | ${q.exact} of ${q.clips} | ${q.missed} | ${q.invented} | ${q.noResult} | ${ex(0)} | ${ex(1)} |`); }
}
