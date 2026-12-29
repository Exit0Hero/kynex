import type { Row } from "../places/pincodes.ts";
import { AREAS, CENTRES, FAR_CITIES, REGIONS, type RegionId } from "./list.ts";

/**
 * What someone said or typed for "Where do you live?": a PIN code, an area ("Chembur"), a city, or a whole sentence
 * ("I stay in Chembur"), in English letters or in Hindi. Everything is looked up on our own server.
 *
 * It never guesses: a name found in several places gives `options` to choose from, and a name matched only by its
 * sound is marked `sure: false`, so the screen reads it back first.
 */
export type Told =
  /** `area`: a well-known area, by its name in AREAS. `centre`: the area one of our centres is in, by that centre's id. */
  | { at: "place"; label: string; pin?: string; area?: string; centre?: string; region: RegionId | null; cityOnly: boolean; sure: boolean }
  | { at: "several"; options: Option[] }
  | { at: "unknown"; pin?: string };
export type Option = { label: string; pin: string };

const NEVER = /[^\p{L}\p{M}\p{N}]+/gu;
const words = (s: string) => s.toLowerCase().normalize("NFC").replace(NEVER, " ").trim().split(/\s+/).filter(Boolean);
/** Words of a sentence around the place, in English and Hindi. */
const FILLER = new Set(
  "i im am is it its the a an my me we our us you in at on of to from near nearby around by and or so live lives living stay stays staying stayed reside resides residing house home flat place area city town village pin code pincode currently now right okay ok yes yeah no please hello hi kynex main mein mai me hum hoon hu hun rehta rehti rahta rahti rehte ghar hai ka ki ke se paas mera meri mere मैं में मे हम हूं हूँ हैं है रहता रहती रहते घर मेरा मेरी मेरे का की के से पास यहां यहाँ वहां और जी हां हाँ पिन कोड शहर इलाका इलाक़ा actually think somewhere side road just".split(" "),
);
const SIDE = new Set(["east", "west", "north", "south", "ईस्ट", "वेस्ट"]);

const DEV: Record<string, string> = { क: "k", ख: "k", ग: "g", घ: "g", ङ: "n", च: "c", छ: "c", ज: "j", झ: "j", ञ: "n", ट: "t", ठ: "t", ड: "d", ढ: "d", ण: "n", त: "t", थ: "t", द: "d", ध: "d", न: "n", प: "p", फ: "f", ब: "b", भ: "b", म: "m", य: "i", र: "r", ल: "l", ळ: "l", व: "v", श: "s", ष: "s", स: "s", ह: "h", "ा": "", अ: "", आ: "", इ: "i", ई: "i", "ि": "i", "ी": "i", उ: "u", ऊ: "u", "ु": "u", "ू": "u", ए: "e", "े": "e", ऐ: "i", "ै": "i", ओ: "o", "ो": "o", औ: "u", "ौ": "u", "ॉ": "o", ऑ: "o", "ं": "n", "ँ": "n", "ृ": "ri", ऋ: "ri" };
/** How a name sounds, near enough that चेंबूर, Chembur and Chembhur are one, and so are Wadala and Vadala. */
export function sound(name: string): string {
  let s = name.toLowerCase().normalize("NFD").replace(/[़्\u200c\u200d]/g, "");
  if (/[ऀ-ॿ]/.test(s)) s = [...s.normalize("NFC")].map((c) => DEV[c] ?? c).join("");
  else
    s = s
      .replace(/[^a-z0-9]/g, "")
      .replace(/ph/g, "f").replace(/ck/g, "k").replace(/ch/g, "c").replace(/sh/g, "s").replace(/([bcdfgjklprt])h/g, "$1")
      .replace(/ee|ea/g, "i").replace(/oo/g, "u").replace(/au/g, "u").replace(/ai/g, "i").replace(/w/g, "v").replace(/z/g, "j").replace(/q/g, "k").replace(/y/g, "i").replace(/a/g, "");
  return s.replace(/[^a-z0-9]/g, "").replace(/m(?=[bcdfgjkpt])/g, "n").replace(/(.)\1+/g, "$1");
}

type Known = { kind: "centre" | "area" | "city" | "far"; region: RegionId | null; label: string; pin?: string; area?: string; centre?: string };
const KNOWN = new Map<string, Known>();
const title = (s: string) => s.replace(/(^|\s)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
const add = (name: string, k: Known) => {
  const key = words(name).join(" ");
  if (!KNOWN.has(key)) KNOWN.set(key, k);
};
// Noida, Gurgaon and Thane are whole cities as well as centres, so naming one does not say how far they live from it.
// Dwarka is also a town in Gujarat, so on its own it is asked about, like any other name found twice.
for (const c of CENTRES) for (const n of [c.name, c.nameHi]) if (c.id !== "dwarka") add(n, { kind: "centre", region: c.region, label: c.name === c.city ? c.name : `${c.name}, ${c.city}`, pin: c.pin, ...(c.name === c.city ? {} : { centre: c.id }) });
for (const [id, r] of Object.entries(REGIONS) as [RegionId, (typeof REGIONS)[RegionId]][]) for (const n of r.names) add(n, { kind: "city", region: id, label: r.name });
for (const [id, list] of Object.entries(AREAS) as [RegionId, string][]) for (const n of list.split(", ")) add(n, { kind: "area", area: n, region: id, label: `${title(n)}, ${REGIONS[id].name}` });
for (const n of FAR_CITIES.split(", ")) add(n, { kind: "far", region: null, label: title(n) });

const DWARKA = new Set(["dwarka", "द्वारका"]);

/** The city area a district belongs to. The state is checked too: "East" or "Central" alone could be anywhere. */
export function regionOfDistrict(district: string, state: string): RegionId | null {
  for (const [id, r] of Object.entries(REGIONS) as [RegionId, (typeof REGIONS)[RegionId]][]) if (r.districts.includes(district) && r.state.includes(state)) return id;
  return null;
}
const regionOfRow = (r: Row) => regionOfDistrict(r.districtKey, r.state.toLowerCase());

type Index = { byPin: Map<string, Row[]>; byName: Map<string, Row[]>; byDistrict: Map<string, Row[]>; states: Set<string>; bySound?: Map<string, Row[]> };
const indexes = new WeakMap<Row[], Index>();
const push = (m: Map<string, Row[]>, k: string, r: Row) => {
  const here = m.get(k);
  if (here) here.push(r);
  else m.set(k, [r]);
};
/** The directory by PIN code, name and district, built once: a search then reads a few rows, not 165,000. */
function indexOf(rows: Row[]): Index {
  let x = indexes.get(rows);
  if (!x) {
    x = { byPin: new Map(), byName: new Map(), byDistrict: new Map(), states: new Set() };
    for (const r of rows) {
      push(x.byPin, r.pin, r);
      x.states.add(r.state.toLowerCase());
      push(x.byName, words(r.key).join(" "), r);
      if (!x.byDistrict.has(r.districtKey)) push(x.byDistrict, r.districtKey, r);
    }
    indexes.set(rows, x);
  }
  return x;
}
/** By sound, only near our centres: across all India too many names sound alike. */
function soundsLike(rows: Row[], name: string): Row[] {
  const x = indexOf(rows);
  if (!x.bySound) {
    x.bySound = new Map();
    for (const r of rows) if (regionOfRow(r)) push(x.bySound, sound(r.key), r);
  }
  return x.bySound.get(sound(name)) ?? [];
}
const KNOWN_SOUND = new Map<string, Known>();
for (const [n, k] of KNOWN) if (!KNOWN_SOUND.has(sound(n))) KNOWN_SOUND.set(sound(n), k);

export const rowsAt = (rows: Row[], pin: string): Row[] => indexOf(rows).byPin.get(pin) ?? [];

const cityOf = (r: Row) => {
  const region = regionOfRow(r);
  return region ? REGIONS[region].name : title(r.district.toLowerCase());
};
const labelOf = (r: Row) => (r.key === cityOf(r).toLowerCase() ? r.main : `${r.main}, ${cityOf(r)}`);

/** The names to look for, longest first: the whole of it, then runs of up to four words, without the filler. */
function phrases(said: string): string[] {
  const w = words(said);
  const out = new Set<string>();
  if (w.length <= 4) out.add(w.join(" "));
  for (let n = Math.min(4, w.length); n >= 1; n--)
    for (let i = 0; i + n <= w.length; i++) {
      const run = w.slice(i, i + n);
      if (FILLER.has(run[0]!) || FILLER.has(run[n - 1]!) || run.every((x) => SIDE.has(x) || /^\d+$/.test(x))) continue;
      if (run.join("").length >= 3) out.add(run.join(" "));
    }
  return [...out];
}

export function readPlace(rows: Row[], text: string, regionOfPin: (pin: string) => RegionId | null | undefined): Told {
  const said = text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
  // A PIN code, also when read out with gaps: "400 071", "4 0 0 0 7 1".
  const pin = /(?<!\d)[1-9](?:[\s-]?\d){5}(?![\s-]?\d)/.exec(said)?.[0].replace(/\D/g, "");
  if (pin) {
    const here = rowsAt(rows, pin);
    if (!here.length) return { at: "unknown", pin };
    const named = here.find((r) => said.toLowerCase().includes(r.key));
    const own = CENTRES.find((c) => c.pin === pin);
    return { at: "place", label: named ? labelOf(named) : own ? `${own.name}, ${pin}` : `${cityOf(here[0]!)}, ${pin}`, pin, region: regionOfPin(pin) ?? null, cityOnly: false, sure: true };
  }

  const x = indexOf(rows);
  const tries = phrases(said);
  const known = tries.map((p) => KNOWN.get(p)).filter((k): k is Known => !!k);
  const place = (k: Known, sure: boolean): Told => ({ at: "place", label: k.label, ...(k.pin ? { pin: k.pin } : {}), ...(k.area ? { area: k.area } : {}), ...(k.centre ? { centre: k.centre } : {}), region: k.region, cityOnly: k.kind === "city", sure });
  const at = (r: Row, sure: boolean): Told => ({ at: "place", label: labelOf(r), pin: r.pin, region: regionOfRow(r), cityOnly: false, sure });
  /** Rows that are one place, or null: the same name in two districts is not. */
  const single = (list: Row[]) => (list.length && new Set(list.map((r) => `${r.districtKey}|${r.state.toLowerCase()}`)).size === 1 ? list[0]! : null);

  const city = known.find((k) => k.kind === "city" || k.kind === "far");
  const names = tries.flatMap((p) => {
    const found = x.byName.get(p);
    return found && !KNOWN.has(p) ? [found] : [];
  });
  // An area we know by name comes first, unless a city was named with it and it is somewhere else.
  const area = known.find((k) => (k.kind === "centre" || k.kind === "area") && (!city || city.region === k.region));
  if (area) {
    // The directory's own PIN code for it, when that name is there exactly once near our centres.
    const own = area.pin ? null : tries.flatMap((p) => (KNOWN.get(p) === area ? [(x.byName.get(p) ?? []).filter((r) => regionOfRow(r) === area.region)] : [])).find((l) => new Set(l.map((r) => r.pin)).size === 1);
    return place(own ? { ...area, pin: own[0]!.pin } : area, true);
  }
  if (city?.region) {
    if (city.region === "delhi" && tries.some((p) => DWARKA.has(p))) return { at: "place", label: "Dwarka, Delhi", pin: CENTRES.find((c) => c.id === "dwarka")!.pin, region: "delhi", cityOnly: false, sure: true };
    const inside = names.map((l) => l.filter((r) => regionOfRow(r) === city.region)).find((l) => l.length);
    return inside ? at(inside[0]!, true) : place(city, true);
  }
  if (city) return place(city, true);

  // A whole state with no centre in it.
  const state = tries.find((p) => x.states.has(p));
  if (state && !Object.values(REGIONS).some((r) => r.state.includes(state))) return { at: "place", label: title(state), region: null, cityOnly: true, sure: true };
  // A district by name (Raigad, Jaipur), before a village of the same name elsewhere.
  for (const p of tries) {
    const d = x.byDistrict.get(p)?.[0];
    if (d) return { at: "place", label: title(d.district.toLowerCase()), region: regionOfRow(d), cityOnly: true, sure: true };
  }
  const found = names[0] ?? (tries.some((p) => DWARKA.has(p)) ? x.byName.get("dwarka") : undefined);
  if (found) {
    const one = single(found);
    if (one) return at(one, true);
    const near = (r: Row) => Number(regionOfRow(r) !== null);
    const seen = new Set<string>();
    const options = [...found]
      .sort((a, b) => near(b) - near(a))
      .filter((r) => !seen.has(r.districtKey) && !!seen.add(r.districtKey))
      .slice(0, 5)
      .map((r) => ({ label: `${r.main}, ${title(r.district.toLowerCase())}`, pin: r.pin }));
    // Our Dwarka centre is in a part of Delhi that India Post lists under other names.
    if (tries.some((p) => DWARKA.has(p))) options.unshift({ label: "Dwarka, Delhi", pin: CENTRES.find((c) => c.id === "dwarka")!.pin });
    return { at: "several", options };
  }
  // Last, by sound: a spelling of one's own, or Hindi letters. Read back before it is used.
  for (const p of tries.filter((t) => t.replace(/\s/g, "").length >= 4)) {
    const trimmed = p.split(" ").filter((w) => !SIDE.has(w)).join(" ");
    const k = KNOWN_SOUND.get(sound(p)) ?? KNOWN_SOUND.get(sound(trimmed));
    if (sound(p).length >= 3 && k) return place(k, false);
    const one = soundsLike(rows, p);
    if (sound(p).length >= 4 && one.length && new Set(one.map((r) => r.pin)).size === 1) return at(one[0]!, false);
  }
  return { at: "unknown" };
}
