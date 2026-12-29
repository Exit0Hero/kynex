import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { config } from "../config.ts";

/**
 * "Where do you live?" search, from India Post's All India Pincode Directory
 * (data.gov.in, Government Open Data Licence – India). Nothing is sent outside Kynex.
 *
 * The file is bundled as seed/pincodes.csv.gz (or seed/pincodes.csv) in the directory's own
 * format: officename, pincode, district, statename columns (others are ignored). Without the
 * file, search answers "not set up" and patients type their area as plain text.
 */
export type Place = { id: string; main: string; secondary: string; label: string };
export type Row = { main: string; key: string; district: string; districtKey: string; state: string; pin: string };

let rows: Row[] | null | undefined; // undefined = not loaded yet; null = no file

// The post-office type and anything after it: "Vashi S.O (Thane)", "Nehru Road SO Mumbai", "Vashind E.D.".
const SUFFIX = /\s+(?:(?:[bshpg]\.\s?[op]|g\.p\.o|e\.d)\.?|[BSHP]O|GPO|ED|EDSO|EDBO|NDSO)(?=$|[\s(.,]).*$/i;
const title = (s: string) => (s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s(\-/.])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase()) : s);
const clean = (s: string) => (/^(na|n\/a|null|-)?$/i.test(s.trim()) ? "" : title(s.trim().replace(/\s+/g, " ")));

/** Splits one CSV line, allowing quoted cells with commas. */
function cells(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i]!;
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") out.push(cur), (cur = "");
    else cur += c;
  }
  out.push(cur);
  return out;
}

/** Reads the directory text into search rows, one per office and PIN code. */
export function parseDirectory(text: string): Row[] {
  const lines = text.split(/\r?\n/);
  const head = cells(lines[0] ?? "").map((h) => h.toLowerCase().replace(/[^a-z]/g, ""));
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
  const iOffice = col("officename", "office");
  const iPin = col("pincode", "pin");
  const iDistrict = col("district", "districtname");
  const iState = col("statename", "state");
  if ([iOffice, iPin, iDistrict, iState].some((i) => i < 0)) throw new Error("The PIN code file needs officename, pincode, district and statename columns.");
  const seen = new Set<string>();
  const out: Row[] = [];
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    const c = cells(line);
    const pin = (c[iPin] ?? "").trim();
    if (!/^\d{6}$/.test(pin)) continue;
    const main = clean((c[iOffice] ?? "").replace(SUFFIX, ""));
    const district = clean(c[iDistrict] ?? "");
    const state = clean(c[iState] ?? "");
    if (!main || (!district && !state) || seen.has(`${main}|${pin}`)) continue;
    seen.add(`${main}|${pin}`);
    out.push({ main, key: main.toLowerCase(), district, districtKey: district.toLowerCase(), state, pin });
  }
  return out;
}

async function load(): Promise<Row[] | null> {
  if (rows !== undefined) return rows;
  const file = [process.env.PINCODES_FILE, config.pincodesFile, config.pincodesFile.replace(/\.gz$/, "")].find((f) => f && existsSync(f));
  if (!file) return (rows = null);
  const raw = await readFile(file);
  rows = parseDirectory((file.endsWith(".gz") ? gunzipSync(raw) : raw).toString("utf8"));
  console.log(`PIN code directory ready (${rows.length} areas).`);
  return rows;
}

/** Every area in the directory, or null without the file. Used to place a PIN code near our centres. */
export const directory = () => load();

const toPlace = (r: Row): Place => {
  const where = [r.district, r.state].filter(Boolean).join(", ");
  const secondary = where ? `${where} ${r.pin}` : r.pin;
  return { id: `${r.main}|${r.pin}`, main: r.main, secondary, label: `${r.main}, ${secondary}` };
};

/** Up to `limit` areas for what was typed: a PIN code (3+ digits) or the start of an area or district name. */
export async function searchPlaces(q: string, limit = 6): Promise<Place[] | null> {
  const all = await load();
  if (!all) return null;
  const text = q.trim().toLowerCase().replace(/\s+/g, " ");
  if (/^\d{3,6}$/.test(text)) return all.filter((r) => r.pin.startsWith(text)).slice(0, limit).map(toPlace);
  // An exact area name first, then names starting with it, then a word inside a name, then districts.
  const exact: Row[] = [];
  const starts: Row[] = [];
  const words: Row[] = [];
  const districts: Row[] = [];
  for (const r of all) {
    if (r.key === text) exact.push(r);
    else if (r.key.startsWith(text)) starts.length < limit && starts.push(r);
    else if (r.key.includes(` ${text}`)) words.length < limit && words.push(r);
    else if (r.districtKey.startsWith(text)) districts.length < limit && districts.push(r);
  }
  return [...exact, ...starts, ...words, ...districts].slice(0, limit).map(toPlace);
}

/** For tests: forget the loaded directory so the next search reads the file again. */
export const resetPlaces = () => (rows = undefined);
