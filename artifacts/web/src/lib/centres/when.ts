/**
 * Reads a day and a time from what a patient says for a visit: "Monday at half past ten", "28 December, 5 pm",
 * "कल सुबह साढ़े दस बजे", "somvar shaam 5 baje". Only what was said is returned, and what is understood is always read
 * back before anything is booked. The centres are open from 9 to 8, so an hour alone is never in doubt.
 */
export interface When {
  day?: string;
  /** Minutes after midnight. It may be a time the calendar does not have (10:15): the page then offers the nearest. */
  minute?: number;
  /** Morning, afternoon or evening. */
  part?: 0 | 1 | 2;
}

const EN = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty".split(" ");
const NTH = "zeroth first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth nineteenth twentieth".split(" ");
const HI: Record<string, number> = {
  ek: 1, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, che: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, gyaarah: 11, barah: 12, baarah: 12,
  एक: 1, दो: 2, तीन: 3, चार: 4, पाँच: 5, पांच: 5, छह: 6, छः: 6, छे: 6, सात: 7, आठ: 8, नौ: 9, दस: 10, ग्यारह: 11, बारह: 12, तेरह: 13, चौदह: 14, पंद्रह: 15, पन्द्रह: 15, सोलह: 16, सत्रह: 17, अठारह: 18, उन्नीस: 19, बीस: 20,
  इक्कीस: 21, बाईस: 22, तेईस: 23, चौबीस: 24, पच्चीस: 25, छब्बीस: 26, सत्ताईस: 27, अट्ठाईस: 28, अठ्ठाईस: 28, उनतीस: 29, तीस: 30, इकतीस: 31,
};
const DAYS = [
  /^(sun|sunday|ravivar|ravivaar|itwar|itvaar|रवि|रविवार|इतवार|संडे)$/u,
  /^(mon|monday|som|somvar|somvaar|somwar|सोम|सोमवार|मंडे)$/u,
  /^(tue|tues|tuesday|mangal|mangalvar|mangalvaar|mangalwar|मंगल|मंगलवार|ट्यूज़डे|ट्यूसडे)$/u,
  /^(wed|wednesday|budh|budhvar|budhvaar|budhwar|बुध|बुधवार|वेडनेसडे)$/u,
  /^(thu|thur|thurs|thursday|guru|guruvar|guruvaar|guruwar|गुरु|गुरुवार|गुरूवार|थर्सडे)$/u,
  /^(fri|friday|shukra|shukravar|shukravaar|shukrawar|शुक्र|शुक्रवार|फ्राइडे)$/u,
  /^(sat|saturday|shani|shanivar|shanivaar|shaniwar|शनि|शनिवार|सैटरडे)$/u,
];
const MONTHS = [/^(jan|january|जनवरी)$/u, /^(feb|february|फ़रवरी|फरवरी)$/u, /^(mar|march|मार्च)$/u, /^(apr|april|अप्रैल)$/u, /^(may|मई)$/u, /^(jun|june|जून)$/u, /^(jul|july|जुलाई)$/u, /^(aug|august|अगस्त)$/u, /^(sep|sept|september|सितंबर|सितम्बर)$/u, /^(oct|october|अक्टूबर|अक्तूबर)$/u, /^(nov|november|नवंबर|नवम्बर)$/u, /^(dec|december|दिसंबर|दिसम्बर)$/u];
const HOUR_WORD = /^(baje|bje|bajay|बजे|oclock|am|pm|clock)$/u;
const MORNING = / (morning|subah|subha|सुबह|am) /u;
const AFTERNOON = / (afternoon|dopahar|dopeher|दोपहर) /u;
const EVENING = / (evening|shaam|sham|शाम) /u;
const NIGHT = / (night|raat|रात) /u;

const add = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** The words as a list: numbers in figures, "28th" for a date, "10:30" kept together. */
function tokens(said: string): string[] {
  const raw = said
    .normalize("NFC")
    .toLowerCase()
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/o['’ ]?\s?clock/g, "oclock")
    .replace(/\b([ap])\.? ?m\b\.?/g, "$1m")
    .replace(/(\d)(am|pm|baje|बजे)/g, "$1 $2")
    .replace(/(\d{1,2})[.:](\d{2})(?!\d)/g, "$1:$2")
    .replace(/[^\p{L}\p{M}\p{N}:]+/gu, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i]!;
    const next = raw[i + 1] ?? "";
    const units = EN.indexOf(next) > 0 && EN.indexOf(next) < 10 ? EN.indexOf(next) : 0;
    const nth = NTH.indexOf(next) > 0 && NTH.indexOf(next) < 10 ? NTH.indexOf(next) : 0;
    const tens = w === "twenty" ? 20 : w === "thirty" ? 30 : w === "forty" || w === "fourty" ? 40 : 0;
    if (tens && (units || nth)) (out.push(nth ? `${tens + nth}th` : String(tens + units)), i++);
    else if (tens) out.push(String(tens));
    // "one" is also "this one", and "do" is also "book kar do": a number only in front of the hour.
    else if ((w === "one" || w === "do" || w === "दो" || w === "second") && !(HOUR_WORD.test(next) || /^(thirty|tarikh|तारीख|तारीख़)$/u.test(next) || (w === "one" && /^(past|at)$/.test(raw[i - 1] ?? "")))) out.push("");
    else if (w === "do") out.push("2");
    else if (EN.indexOf(w) > 0) out.push(String(EN.indexOf(w)));
    else if (NTH.indexOf(w) > 0) out.push(`${NTH.indexOf(w)}th`);
    else if (w === "thirtieth") out.push("30th");
    else if (HI[w]) out.push(String(HI[w]));
    else out.push(w.replace(/^(\d{1,2})(st|nd|rd|th)$/, "$1th"));
  }
  return out.filter(Boolean);
}

export function readWhen(said: string, today: string, lastDay: string): When {
  let t = tokens(said);
  const out: When = {};
  const text = () => ` ${t.join(" ")} `;
  const all = text();

  // The day: by its date first, then today or tomorrow, then the day of the week.
  const onDate = (n: number, month?: number) => {
    for (let d = today; d <= lastDay; d = add(d, 1)) if (Number(d.slice(8)) === n && (month === undefined || Number(d.slice(5, 7)) === month + 1)) return d;
    return undefined;
  };
  const m = t.findIndex((w) => MONTHS.some((x) => x.test(w)));
  if (m >= 0) {
    const month = MONTHS.findIndex((x) => x.test(t[m]!));
    const num = (i: number) => (/^\d{1,2}(th)?$/.test(t[i] ?? "") ? parseInt(t[i]!) : 0);
    const at = num(m - 1) ? m - 1 : t[m - 1] === "of" && num(m - 2) ? m - 2 : num(m + 1) ? m + 1 : -1;
    if (at >= 0) {
      out.day = onDate(num(at), month);
      t = t.filter((_, i) => i !== at && i !== m);
    }
  }
  if (!out.day) {
    const i = t.findIndex((w, k) => /^\d{1,2}th$/.test(w) || (/^\d{1,2}$/.test(w) && /^(tarikh|taarikh|तारीख|तारीख़)$/u.test(t[k + 1] ?? "")));
    if (i >= 0) {
      out.day = onDate(parseInt(t[i]!));
      t = t.filter((_, k) => k !== i);
    }
  }
  if (!out.day) {
    if (/ (day after tomorrow|parson|parso|परसों|परसो) /u.test(all)) out.day = add(today, 2);
    else if (/ (tomorrow|kal|कल) /u.test(all)) out.day = add(today, 1);
    else if (/ (today|aaj|आज) /u.test(all)) out.day = today;
  }
  if (!out.day) {
    const w = t.map((x) => DAYS.findIndex((d) => d.test(x))).find((x) => x >= 0);
    if (w !== undefined) for (let n = 1; n <= 7 && !out.day; n++) if (weekday(add(today, n)) === w) out.day = add(today, n);
  }

  // The time.
  const hourOf = (i: number) => (/^\d{1,2}$/.test(t[i] ?? "") && Number(t[i]) >= 1 && Number(t[i]) <= 12 ? Number(t[i]) : 0);
  let h = 0;
  let min = 0;
  for (let i = 0; i < t.length && !h; i++) {
    const w = t[i]!;
    const clock = /^(\d{1,2}):([0-5]\d)$/.exec(w);
    if (clock && Number(clock[1]) >= 1 && Number(clock[1]) <= 23) [h, min] = [Number(clock[1]), Number(clock[2])];
    else if (w === "half" && t[i + 1] === "past" && hourOf(i + 2)) [h, min] = [hourOf(i + 2), 30];
    else if (w === "quarter" && t[i + 1] === "past" && hourOf(i + 2)) [h, min] = [hourOf(i + 2), 15];
    else if (/^(saadhe|sadhe|saade|साढ़े|साढ़े|साढे)$/u.test(w) && hourOf(i + 1)) [h, min] = [hourOf(i + 1), 30];
    else if (/^(sava|savaa|सवा)$/u.test(w) && hourOf(i + 1)) [h, min] = [hourOf(i + 1), 15];
    else if (/^(paune|पौने)$/u.test(w) && hourOf(i + 1)) [h, min] = [hourOf(i + 1) - 1 || 12, 45];
    else if (/^(dedh|डेढ़|डेढ़)$/u.test(w)) [h, min] = [1, 30];
    else if (/^(dhai|ढाई)$/u.test(w)) [h, min] = [2, 30];
    else if (hourOf(i) && /^(00|15|30|45)$/.test(t[i + 1] ?? "")) [h, min] = [hourOf(i), Number(t[i + 1])];
    else if (hourOf(i) && HOUR_WORD.test(t[i + 1] ?? "")) h = hourOf(i);
  }
  if (!h) {
    // A number on its own: up to 12 it is the hour, above that it is the date.
    const lone = t.filter((w) => /^\d{1,2}$/.test(w)).map(Number);
    h = lone.find((n) => n >= 1 && n <= 12) ?? 0;
    const date = lone.find((n) => n > 12 && n <= 31);
    if (date && !out.day) out.day = onDate(date);
  }
  if (h) {
    const late = / pm /.test(all) || EVENING.test(all) || NIGHT.test(all) || AFTERNOON.test(all);
    const early = MORNING.test(all);
    if (h <= 12) h = h === 12 ? 12 : early ? h : h <= 7 || late ? h + 12 : h;
    out.minute = h * 60 + min;
  } else if (/ (noon|midday) /.test(all)) out.minute = 720;
  if (MORNING.test(all)) out.part = 0;
  else if (AFTERNOON.test(all)) out.part = 1;
  else if (EVENING.test(all)) out.part = 2;
  return out;
}

const NEGATIVE = / (no|not|don t|dont|don't|never|nahi|nahin|mat|नहीं|नही|मत|ना) /u;
const plain = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}']+/gu, " ").trim()} `;
/** What they ask for in words other than a day or a time. A "not" in front of it is never taken as asking for it. */
export function readAsk(said: string): "cancel" | "change" | "book" | "next" | null {
  const t = plain(said);
  if (NEGATIVE.test(t)) return null;
  if (/ (cancel|cancelled|रद्द|कैंसल|कैंसिल) /u.test(t)) return "cancel";
  if (/ (change|move|reschedule|another time|different time|badal|badalna|badlo|बदल|बदलना|बदलो|बदलें|बदलिए) /u.test(t)) return "change";
  if (/ (book|बुक) /u.test(t)) return "book";
  if (/ (continue|next|carry on|go on|aage|आगे) /u.test(t)) return "next";
  return null;
}
