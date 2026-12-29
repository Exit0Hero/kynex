import { getDb, schema } from "@kynex/db";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { Router } from "express";
import { ageOn } from "../auth/age.ts";
import { requireRole } from "../auth/sessions.ts";
import { checkAnswer, isVisible, withResolvedOptions, type Answers, type Question, MEASURE_UNKNOWN } from "../questionnaire/logic.ts";
import { ABOUT, afterPlaces, allTwelve, check12, clash12, complete, FROM_SAID, IDS, is12, LATER, next12, safety12, settleClash, TWELVE_VERSION, twelveFor, type Answers12, type ClashAnswer, type Hurt, type Id12, type Q12 } from "../questionnaire/twelve.ts";
import { applyUnderstanding, understandByRules, type Lang } from "../questionnaire/understand.ts";
import { understandDetailed } from "../questionnaire/understand-detailed.ts";
import { ack12, apply12, closer12, nothingMore, readClash, understand12 } from "../questionnaire/understand12.ts";
import { isLeg, legFrom, legIn, legOf, legWhole, listFrom, signsIn, spreadFrom, spreadIn, toldFrom, type Leg } from "../questionnaire/told12.ts";
import { answeredOnDay, dayOf, loadDetailed, openD, saveD } from "./detailed.ts";
import { keep, loadState, saveAnswer } from "./questionnaire.ts";

const { questionnaireAnswers, safetyFlags, signupSaid, users } = schema;

/**
 * The sign-up with the project head's 12 questions (approved 23 Dec 2026): by talking to Kynex or by tapping.
 * The questions, their choices and the two safety rules live in questionnaire/twelve.ts. No algorithm runs here:
 * every answer is saved, with the version of the list and the date, for use later.
 */
export const signup12Router = Router();

const GENDERS = ["female", "male", "other", "prefer_not_to_say"] as const;
type Gender = (typeof GENDERS)[number];
/** The gender as the published sheet's question words it, where it has that choice. */
const SHEET_GENDER: Partial<Record<Gender, string>> = { female: "Female", male: "Male", prefer_not_to_say: "Prefer not to say" };

/**
 * Kept beside the answers, in signup_said (28 Dec 2026):
 * - spread: which leg or arm the patient named, and how far down (told12.ts);
 * - leg: the answer to "Does it go down your leg?", which leg and how far down (told12.ts);
 * - told: the safety signs they mentioned, so the line can be asked as "You told me ... Is that right?";
 * - both: the movements they have said make the pain worse AND better, so that is asked once;
 * - "s.safety": "Not asked", for a sign-up finished without the safety check (safetyAsked in questionnaire/switch.ts);
 * - "s2.how", "s3.how": for each safety line, whether the answer was tapped or spoken.
 */
export const KEPT = { spread: "s1.spread", leg: "s1.leg", told: "s.told", both: "s56.both" } as const;
export const NOT_ASKED = { key: "s.safety", text: "Not asked" } as const;
const howKey = (id: Id12) => `${id}.how`;
const jsonOf = (t: string | undefined): unknown => {
  try {
    return t ? JSON.parse(t) : null;
  } catch {
    return null;
  }
};

async function load(userId: string) {
  const { db } = await getDb();
  const rows = await db.select({ key: signupSaid.key, text: signupSaid.text, words: signupSaid.words }).from(signupSaid).where(and(eq(signupSaid.userId, userId), inArray(signupSaid.key, ["s4", howKey("s2"), howKey("s3"), ...Object.values(KEPT)])));
  const keptText = (key: string) => rows.find((r) => r.key === key)?.text;
  const kept = { howLong: keptText("s4") || null, spread: spreadFrom(keptText(KEPT.spread)), leg: legFrom(keptText(KEPT.leg)), told: toldFrom(keptText(KEPT.told)), toldWords: rows.find((r) => r.key === KEPT.told)?.words ?? "", both: listFrom(keptText(KEPT.both)), how: { s2: keptText(howKey("s2")), s3: keptText(howKey("s3")) } as Partial<Record<Id12, string>> };
  const sheet = await loadState(userId);
  const answers: Answers12 = {};
  for (const id of IDS) if (sheet.answers[id] !== undefined) answers[id] = sheet.answers[id];
  const [stop] = await db
    .select({ questionId: safetyFlags.questionId, kind: safetyFlags.kind })
    .from(safetyFlags)
    .where(and(eq(safetyFlags.userId, userId), eq(safetyFlags.stopped, 1), isNull(safetyFlags.acknowledgedAt), inArray(safetyFlags.questionId, IDS)));
  const [person] = await db.select({ origin: users.origin, journey: users.journey }).from(users).where(eq(users.id, userId));
  return { sheet, answers, kept, stop: stop ?? null, placeDone: person?.origin === "centre" || !!person?.journey };
}

function aboutOf(s: Awaited<ReturnType<typeof load>>) {
  const { profile, answers, all } = s.sheet;
  const num = (id: string) => (typeof answers[id] === "number" ? (answers[id] as number) : null);
  /** Height or weight: the number the patient set, "unknown" when they said they don't know, null when not answered. */
  const measure = (id: string): number | typeof MEASURE_UNKNOWN | null => (answers[id] === MEASURE_UNKNOWN ? MEASURE_UNKNOWN : num(id));
  const range = (id: string, min: number, max: number) => {
    const q = all.find((x) => x.questionId === id && x.active);
    return { min: q?.minValue ?? min, max: q?.maxValue ?? max };
  };
  const born = profile.dateOfBirth ? (ageOn(profile.dateOfBirth, new Date()) ?? null) : null;
  return {
    gender: (GENDERS as readonly string[]).includes(profile.gender ?? "") ? profile.gender : null,
    // Owner, 29 Dec 2026: age only from the confirmed date of birth; an age typed in an older sign-up is not used.
    age: born,
    /** The age comes from a date of birth the clinic entered, so it is shown and not asked. */
    ageKnown: born !== null,
    heightCm: measure(ABOUT.height),
    weightKg: measure(ABOUT.weight),
    ranges: { age: { min: 18, max: range(ABOUT.age, 18, 100).max }, heightCm: range(ABOUT.height, 120, 220), weightKg: range(ABOUT.weight, 30, 200) },
  };
}

/** Gender, then height and weight each set or answered "I don't know". Age is the profile's date of birth, not a step here. */
const aboutDone = (a: ReturnType<typeof aboutOf>) => !!a.gender && a.heightCm !== null && a.weightKg !== null;

/** What the leg question shows now; null when the pain is not in the back. */
const legNow = (s: Awaited<ReturnType<typeof load>>) => legOf(Array.isArray(s.answers.s1) ? (s.answers.s1 as Hurt[]) : [], s.kept.leg, s.kept.spread);

function view(s: Awaited<ReturnType<typeof load>>) {
  const about = aboutOf(s);
  const leg = legNow(s);
  return {
    version: TWELVE_VERSION,
    questions: twelveFor(s.answers),
    /**
     * The safety questions while they are switched off. `answered`: given earlier, when they were still asked, so the
     * summary goes on showing it. Not answered: the summary says "Not asked".
     */
    notAsked: allTwelve(s.answers)
      .filter((q) => q.safety && !twelveFor(s.answers).some((x) => x.id === q.id))
      .map((q) => ({ ...q, answered: complete(q, s.answers[q.id]) })),
    answers: s.answers,
    /** The first question still to answer, or null when all of them are answered. */
    next: next12(s.answers)?.id ?? null,
    about,
    aboutDone: aboutDone(about),
    /** "Where do you live?" is answered: they chose a centre or the app, or their clinic added them. */
    placeDone: s.placeDone,
    /** How long, as the patient said it ("more than 6 years"). Null: picked from the choices. */
    howLong: s.answers.s4 !== undefined ? s.kept.howLong : null,
    spread: s.kept.spread,
    /** "Does it go down your leg?": the answer, or what was already said. Null: the pain is not in the back. */
    leg,
    /** Question 1 is answered and the leg question is still to ask. */
    legAsk: !!leg && !leg.done && complete(twelveFor(s.answers)[0]!, s.answers.s1),
    told: Object.entries(s.kept.told).map(([line, sign]) => ({ line, sign })),
    /** The same thing marked as making the pain worse and better: asked once, never decided here. */
    clash: clash12(s.answers, s.kept.both),
    stop: s.stop,
    done: s.sheet.done,
  };
}

/** Saves one answer of the 12 (null clears it). The safety flag follows the latest answer. */
async function save12(who: { userId: string; clinicId: string }, q: Q12, value: unknown) {
  const { db } = await getDb();
  await db.delete(safetyFlags).where(and(eq(safetyFlags.userId, who.userId), eq(safetyFlags.questionId, q.id)));
  if (value === null) {
    await db.delete(questionnaireAnswers).where(and(eq(questionnaireAnswers.userId, who.userId), eq(questionnaireAnswers.questionId, q.id)));
    if (q.safety) await db.delete(signupSaid).where(and(eq(signupSaid.userId, who.userId), eq(signupSaid.key, howKey(q.id))));
    return;
  }
  if (q.safety) await db.delete(signupSaid).where(and(eq(signupSaid.userId, who.userId), eq(signupSaid.key, NOT_ASKED.key)));
  await db
    .insert(questionnaireAnswers)
    .values({ clinicId: who.clinicId, userId: who.userId, questionId: q.id, setVersion: TWELVE_VERSION, value })
    .onConflictDoUpdate({ target: [questionnaireAnswers.userId, questionnaireAnswers.questionId], set: { value, setVersion: TWELVE_VERSION, answeredAt: new Date() } });
  const flag = safety12(q, value);
  if (flag) await db.insert(safetyFlags).values({ clinicId: who.clinicId, userId: who.userId, questionId: q.id, kind: flag.kind, stopped: flag.stop ? 1 : 0 });
}

/** Question 1 has changed: questions 3 and 5 keep only what they still offer. */
async function tidyAfterPlaces(who: { userId: string; clinicId: string }, answers: Answers12) {
  const changes = afterPlaces(answers);
  const qs = twelveFor(answers);
  for (const [id, value] of Object.entries(changes) as [Id12, unknown][]) await save12(who, qs.find((q) => q.id === id)!, value);
}

signup12Router.get("/signup12", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(view(await load(req.user!.id)));
});

/** About you: gender, age, height and weight, entered directly on one screen. Send only what has changed. */
signup12Router.put("/signup12/about", requireRole("patient"), async (req, res) => {
  const body = (req.body ?? {}) as { gender?: unknown; age?: unknown; heightCm?: unknown; weightKg?: unknown };
  const userId = req.user!.id;
  const s = await load(userId);
  if (!s.sheet.set) return void res.status(409).json({ error: "The questions aren't ready yet." });
  if (s.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });
  const { db } = await getDb();
  const who = { userId, clinicId: req.user!.clinicId, setVersion: s.sheet.set.version };
  const about = aboutOf(s);

  // Age is never taken here: it comes from the date of birth on the profile (owner, 29 Dec 2026). A sent age is ignored.
  const numbers: [unknown, string, { min: number; max: number }, string][] = [
    [body.heightCm, ABOUT.height, about.ranges.heightCm, "height in cm"],
    [body.weightKg, ABOUT.weight, about.ranges.weightKg, "weight in kg"],
  ];
  const toSave: [Question, number | typeof MEASURE_UNKNOWN][] = [];
  for (const [raw, id, range, name] of numbers) {
    if (raw === undefined) continue;
    const q = s.sheet.all.find((x) => x.questionId === id && x.active);
    if (!q) return void res.status(409).json({ error: "The questions aren't ready yet." });
    if (raw === MEASURE_UNKNOWN) {
      toSave.push([q, MEASURE_UNKNOWN]);
      continue;
    }
    const n = typeof raw === "number" && Number.isInteger(raw) ? raw : NaN;
    if (!(n >= range.min && n <= range.max)) return void res.status(400).json({ error: `Enter your ${name} as a number from ${range.min} to ${range.max}.` });
    const checked = checkAnswer(q, n);
    if (!checked.ok) return void res.status(400).json({ error: checked.message });
    toSave.push([q, n]);
  }
  if (body.gender !== undefined && !(GENDERS as readonly unknown[]).includes(body.gender)) return void res.status(400).json({ error: "Pick one of the choices." });

  for (const [q, n] of toSave) await saveAnswer(who, q, n);
  if (body.gender !== undefined) {
    const gender = body.gender as Gender;
    const q = s.sheet.all.find((x) => x.questionId === ABOUT.gender && x.active);
    const worded = SHEET_GENDER[gender];
    // The sheet's own gender question keeps the same answer where it has that choice ("Other" it does not have).
    if (q && worded && q.options.includes(worded)) await saveAnswer(who, q, worded);
    else if (q) await saveAnswer(who, q, null);
    await db.update(users).set({ gender, updatedAt: new Date() }).where(eq(users.id, userId));
  }
  res.json(view(await load(userId)));
});

/** For each line of a safety question: was its answer tapped, or spoken? Only lines the question has. Null: not sent. */
function howOf(q: Q12, raw: unknown): Record<string, "tap" | "voice"> | null {
  if (!q.safety || typeof raw !== "object" || raw === null) return null;
  const lines = q.kind === "one" ? [q.id as string] : q.options.filter((o) => o !== q.none);
  const out = Object.fromEntries(lines.flatMap((l) => ((raw as Record<string, unknown>)[l] === "tap" || (raw as Record<string, unknown>)[l] === "voice" ? [[l, (raw as Record<string, "tap" | "voice">)[l]!]] : [])));
  return Object.keys(out).length ? out : null;
}

/** Saves one of the 12, answered on the screen. */
signup12Router.put("/signup12/answers/:id", requireRole("patient"), async (req, res) => {
  const id = String(req.params.id);
  if (!is12(id)) return void res.status(404).json({ error: "That question isn't one of the 12." });
  const userId = req.user!.id;
  const s = await load(userId);
  if (s.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });
  const q = twelveFor(s.answers).find((x) => x.id === id);
  if (!q) return void res.status(409).json({ error: "This question isn't asked at the moment." });
  // While talking, a place touched on the body is kept at once, before its exact spot and how bad it is.
  const partial = id === "s1" && (req.body as { partial?: unknown } | undefined)?.partial === true;
  const value = (req.body as { value?: unknown } | undefined)?.value;
  const checked = partial && Array.isArray(value) && value.length === 0 ? ({ ok: true, value: null } as const) : check12(q, value, partial);
  if (!checked.ok) return void res.status(400).json({ error: checked.message });
  const who = { userId, clinicId: req.user!.clinicId };
  await save12(who, q, checked.value);
  if (id === "s1") await tidyAfterPlaces(who, { ...s.answers, s1: checked.value ?? undefined });
  // Picked by touch: the words an earlier spoken answer came from no longer describe it.
  const { db } = await getDb();
  await db.delete(signupSaid).where(and(eq(signupSaid.userId, userId), inArray(signupSaid.key, [id, howKey(id)])));
  // A line whose answer has not changed keeps the record of how it was first given.
  const was = s.answers[id];
  const same = (line: string) => (Array.isArray(was) && Array.isArray(checked.value) ? was.includes(line) === checked.value.includes(line) : was === checked.value);
  const how = { ...Object.fromEntries(Object.entries(howOf(q, jsonOf(s.kept.how[id])) ?? {}).filter(([line]) => was !== undefined && same(line))), ...howOf(q, (req.body as { how?: unknown } | undefined)?.how) };
  if (Object.keys(how).length) await keep(who, { key: howKey(id), kind: "how", text: JSON.stringify(how), words: "" });
  res.json(view(await load(userId)));
});

/** The leg or arm heard earlier is not right: it is taken away. */
signup12Router.delete("/signup12/spread", requireRole("patient"), async (req, res) => {
  const { db } = await getDb();
  await db.delete(signupSaid).where(and(eq(signupSaid.userId, req.user!.id), eq(signupSaid.key, KEPT.spread)));
  res.json(view(await load(req.user!.id)));
});

/** Keeps the answer to the leg question. "It does not" takes away a leg heard earlier, so the two never disagree. */
async function keepLeg(who: { userId: string; clinicId: string }, s: Awaited<ReturnType<typeof load>>, leg: Leg, words = "") {
  const kept: Leg = { which: leg.which, far: leg.which === "none" ? null : leg.far, done: leg.done && legWhole(leg) };
  await keep(who, { key: KEPT.leg, kind: "leg", text: JSON.stringify(kept), words: words.slice(0, 300) });
  if (kept.which !== "none" || !kept.done || s.kept.spread?.limb !== "leg") return;
  const { db } = await getDb();
  await db.delete(signupSaid).where(and(eq(signupSaid.userId, who.userId), eq(signupSaid.key, KEPT.spread)));
}
/** "Does it go down your leg?", answered on the screen. `done` false: only one of its two parts so far. */
signup12Router.put("/signup12/leg", requireRole("patient"), async (req, res) => {
  const leg = req.body as unknown;
  if (!isLeg(leg) || (leg.done && !legWhole(leg))) return void res.status(400).json({ error: "Pick from the choices." });
  const userId = req.user!.id;
  const s = await load(userId);
  if (s.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });
  if (!legNow(s)) return void res.status(409).json({ error: "This is asked only when the pain is in the back." });
  await keepLeg({ userId, clinicId: req.user!.clinicId }, s, leg);
  res.json(view(await load(userId)));
});

/** Which is right, where one thing was marked as making the pain worse and better. */
async function settle(who: { userId: string; clinicId: string }, s: Awaited<ReturnType<typeof load>>, answer: ClashAnswer) {
  const clash = clash12(s.answers, s.kept.both);
  if (!clash) return;
  const change = settleClash(s.answers, clash, answer);
  if ("both" in change) await keep(who, { key: KEPT.both, kind: "both", text: JSON.stringify([...s.kept.both, change.both]), words: "" });
  else await save12(who, twelveFor(s.answers).find((q) => q.id === change.id)!, change.value);
}
signup12Router.put("/signup12/clash", requireRole("patient"), async (req, res) => {
  const answer = (req.body as { answer?: unknown } | undefined)?.answer;
  if (answer !== "worse" && answer !== "better" && answer !== "both") return void res.status(400).json({ error: "Pick one of the choices." });
  const userId = req.user!.id;
  const s = await load(userId);
  if (s.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });
  await settle({ userId, clinicId: req.user!.clinicId }, s, answer);
  res.json(view(await load(userId)));
});

/** How often one person can send words to be understood in an hour (each spoken turn is one). */
const TURNS_PER_HOUR = 240;
/** "Yes, that's right": nothing but agreement, with no "no" in it. */
const plainYes = (t: string) => /^(yes|yeah|yep|yup|correct|right|haan|han|ji|sahi|bilkul|हाँ|हां|जी|सही|बिल्कुल)(?![\p{L}\p{M}])/iu.test(t.trim()) && !/\b(no|not|nahi|nahin|but|lekin)\b|नहीं|लेकिन/i.test(t);
const turns = new Map<string, number[]>();

/**
 * The patient's own words, from the talk way. Everything they answer among the 12 is saved in one go, so none of it
 * is asked again. What they say beyond the 12 (their goal, their sleep, their age) is kept too: it answers the
 * questions the app asks later, so those are not asked either. The two safety questions are never filled from here.
 */
signup12Router.post("/signup12/said", requireRole("patient"), async (req, res) => {
  const body = (req.body ?? {}) as { text?: unknown; lang?: unknown; focus?: unknown; labels?: unknown; more?: unknown };
  /** Kynex has just asked "Is there anything else?", so a "no" ends the list and never replaces it with "None". */
  const more = body.more === true;
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const lang: Lang = body.lang === "hi" ? "hi" : "en";
  const focus = typeof body.focus === "string" && body.focus.length <= 8 ? body.focus : undefined;
  const labels: Record<string, string> = {};
  if (body.labels && typeof body.labels === "object") {
    for (const [k, v] of Object.entries(body.labels as Record<string, unknown>).slice(0, 40)) if (typeof v === "string" && v.length <= 120) labels[k] = v;
  }
  if (!text || text.length > 1500) return void res.status(400).json({ error: "Send the patient's words as text, up to 1500 characters." });
  const userId = req.user!.id;
  const now = Date.now();
  const mine = (turns.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (mine.length >= TURNS_PER_HOUR) return void res.status(429).json({ error: "Too many answers at once. Please try again in a while." });
  mine.push(now);
  turns.set(userId, mine);

  const s = await load(userId);
  if (!s.sheet.set) return void res.status(409).json({ error: "The questions aren't ready yet." });
  if (s.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });
  const who = { userId, clinicId: req.user!.clinicId, setVersion: s.sheet.set.version };

  // "You said standing makes it both worse and better. Which is right?"
  if (focus === "clash") {
    const which = readClash(text);
    if (which) await settle(who, s, which);
    res.setHeader("Cache-Control", "no-store");
    return void res.json({ state: view(await load(userId)), heard: { keys: which ? ["clash"] : [], ack: ack12([], false, lang, !!which), noted: false, closer: null, done: false } });
  }

  // Which leg or arm, and any safety sign named in passing: kept, and never an answer (told12.ts).
  const spread = spreadIn(text, s.kept.spread);
  const newSpread = !!spread && JSON.stringify(spread) !== JSON.stringify(s.kept.spread);
  if (newSpread) await keep(who, { key: KEPT.spread, kind: "spread", text: JSON.stringify(spread), words: text.slice(0, 300) });
  const signs = signsIn(text).filter((x) => !s.kept.told[x.line]);
  if (signs.length) await keep(who, { key: KEPT.told, kind: "told", text: JSON.stringify({ ...s.kept.told, ...Object.fromEntries(signs.map((x) => [x.line, x.sign])) }), words: [s.kept.toldWords, text.slice(0, 300)].filter(Boolean).join(" / ") });
  // Said again after the leg question was answered ("sorry, it is my right leg"): that answer follows.
  if (newSpread && spread.limb === "leg" && s.kept.leg && focus !== "leg") {
    const which = spread.side ?? s.kept.leg.which;
    const far = spread.end ? "foot" : (spread.far ?? s.kept.leg.far);
    await keepLeg(who, s, { which: which === "none" ? null : which, far, done: s.kept.leg.done }, text);
  }
  // "Does it go down your leg?" Both parts can be said at once or one after the other; a plain yes confirms what is shown.
  if (focus === "leg") {
    const shown = legNow({ ...s, kept: { ...s.kept, spread } });
    const read = legIn(text);
    const yes = !read.which && !read.far && !!shown && legWhole(shown) && plainYes(text);
    if (shown && (read.which || read.far || yes)) {
      // The side changes on its own; "to the foot" said before still stands unless they say otherwise.
      const now: Leg = { which: read.which ?? (shown.which === "none" ? null : shown.which), far: read.far ?? shown.far, done: true };
      await keepLeg(who, s, now, text);
      const done = legWhole(now);
      res.setHeader("Cache-Control", "no-store");
      return void res.json({ state: view(await load(userId)), heard: { keys: done ? ["leg"] : [], ack: ack12([], false, lang, true), noted: true, closer: null, done: false } });
    }
  }
  /** Something was kept, even where the question just asked is still open. */
  const noted = newSpread || signs.length > 0;

  // The 12.
  const asked = focus && is12(focus) ? focus : undefined;
  // Two answers where only one fits: neither is saved. The app shows both and asks which is closer.
  const closer = closer12(text, asked, labels);
  const none = twelveFor(s.answers).find((q) => q.id === asked)?.none;
  const found = understand12(text, lang, s.answers, asked, labels).filter((f) => !(f.id === asked && (closer || (more && Array.isArray(f.value) && f.value.length === 1 && f.value[0] === none))));
  if (closer) await keep(who, { key: `${asked}.both`, kind: "said", text: "", words: text.slice(0, 200) });
  const applied = apply12(found, s.answers);
  const after: Answers12 = { ...s.answers };
  for (const a of applied) {
    await save12(who, a.q, a.value);
    after[a.id] = a.value;
    await keep(who, { key: a.id, kind: "said", text: a.text, words: a.words });
  }
  if (applied.some((a) => a.id === "s1")) await tidyAfterPlaces(who, after);

  // Beyond the 12: About you, and the questions the app asks later. The same rules as before, on those questions only.
  const today = new Date();
  const beyond = new Set<string>([...FROM_SAID, ABOUT.age, ABOUT.height, ABOUT.weight, ABOUT.gender]);
  const can = s.sheet.all.filter((q) => beyond.has(q.questionId) && isVisible(q, s.sheet.profile, s.sheet.answers, today) && q.safetyAction === "").map((q) => withResolvedOptions(q, s.sheet.answers));
  const extra = understandByRules(text, lang, can, s.sheet.answers as Answers, focus && beyond.has(focus) ? focus : undefined, labels);
  const beyondThe12 = applyUnderstanding(extra, s.sheet.all, s.sheet.profile, s.sheet.answers as Answers, today);
  for (const a of beyondThe12.answers) {
    if (!beyond.has(a.question.questionId)) continue;
    await saveAnswer(who, a.question, a.value);
    await keep(who, { key: a.question.questionId, kind: "said", text: a.found.text, words: a.found.words });
  }
  for (const x of beyondThe12.extras) await keep(who, { key: x.key, kind: "extra", text: x.text, words: x.words });

  // Said outright at sign-up, and one of the detailed assessment's one-answer questions ("mornings are the worst"): kept,
  // so it is not asked there. Its "choose all that apply" questions are still asked, because one thing named in passing
  // is not the whole answer.
  const d = await loadDetailed(userId);
  for (const f of understandDetailed(text, d.questions, d.sheet.answers)) {
    const q = d.questions.find((x) => x.id === f.id)!;
    if ((q.kind !== "one" && q.kind !== "number") || d.answers[f.id] !== undefined) continue;
    await saveD(who, d, q, f.value);
    await keep(who, { key: f.id, kind: "said", text: "", words: f.words.slice(0, 200) });
  }

  const nothingHelped = beyondThe12.extras.some((x) => x.key === "x.helped" && x.text === "nothing");
  const keys = [...applied.map((a) => a.id as string), ...beyondThe12.answers.filter((a) => beyond.has(a.question.questionId)).map((a) => a.question.questionId)];
  res.setHeader("Cache-Control", "no-store");
  res.json({ state: view(await load(userId)), heard: { keys, ack: ack12(found.filter((f) => applied.some((a) => a.id === f.id)), nothingHelped, lang, noted || keys.length + beyondThe12.extras.length > 0), noted, closer: closer ? { id: asked, options: closer } : null, done: more && nothingMore(text) } });
});

/** Finishes the sign-up once About you and every question that is asked are answered and no safety stop is open. */
signup12Router.post("/signup12/finish", requireRole("patient"), async (req, res) => {
  const userId = req.user!.id;
  const s = await load(userId);
  if (s.stop) return void res.status(409).json({ error: "Please call your clinic before going on." });
  if (!aboutDone(aboutOf(s))) return void res.status(400).json({ error: "One thing still needs an answer: about you.", missing: "about" });
  const missing = twelveFor(s.answers).find((q) => !complete(q, s.answers[q.id]));
  // Named in its own words, with its id so the app can open it with one tap. Never a code.
  if (missing) return void res.status(400).json({ error: `One question still needs an answer: “${missing.prompt}”`, missing: missing.id });
  // The record says it in words, so nobody reads the missing answers as "none".
  if (allTwelve(s.answers).some((q) => q.safety && !twelveFor(s.answers).some((x) => x.id === q.id) && s.answers[q.id] === undefined)) await keep({ userId, clinicId: req.user!.clinicId }, { ...NOT_ASKED, kind: "note", words: "" });
  const { db } = await getDb();
  await db.update(users).set({ questionnaireDoneAt: new Date(), updatedAt: new Date() }).where(eq(users.id, userId));
  res.json(view(await load(userId)));
});

const NOT_NOW = "later.notnow";

/**
 * The one question the app may ask on Home today, or none. At most one a day: once a question has been answered or
 * put off ("Not now"), nothing more is asked until tomorrow. Only after sign-up, never while a safety stop is open,
 * and never a question that already has an answer (by tap, or from what the patient said aloud).
 *
 * One list (26 Dec 2026): until the detailed assessment is done its questions come first, but only for someone who
 * pressed "Later" on the assessment's own card, and from the next day. Until then Home shows that card and no second
 * question. The safety question is left for the assessment itself, where every line is read in full.
 */
async function laterCard(userId: string) {
  const { db } = await getDb();
  const d = await loadDetailed(userId);
  const { sheet } = d;
  if (!sheet.set || !openD(d)) return null;
  const today = dayOf(new Date());
  const waiting = d.questions.filter((q) => d.answers[q.id] === undefined);
  if (waiting.length && (!d.putOff || dayOf(d.putOff) === today)) return null;
  if (await answeredOnDay(userId, today)) return null;
  const [putOff] = await db.select({ at: signupSaid.updatedAt }).from(signupSaid).where(and(eq(signupSaid.userId, userId), eq(signupSaid.key, NOT_NOW)));
  if (putOff && dayOf(putOff.at) === today) return null;
  if (waiting.length) {
    const q = waiting.find((x) => !x.safety);
    if (!q) return null;
    const type = { number: "Number 0-10", one: "Single choice", many: "Multiple choice", goal: "Goal picker" }[q.kind];
    // No typing on the card: the patient's own words are left for the assessment.
    return { id: q.id, prompt: q.prompt, answerType: type, options: q.kind === "number" ? Array.from({ length: 11 }, (_, i) => String(i)) : q.options.filter((o) => o !== "Write my own"), told: q.told };
  }
  const now = new Date();
  for (const id of LATER) {
    const q = sheet.all.find((x) => x.questionId === id);
    if (!q || !isVisible(q, sheet.profile, sheet.answers, now) || sheet.answers[id] !== undefined) continue;
    const r = withResolvedOptions(q, sheet.answers);
    return { id, prompt: r.prompt, answerType: r.answerType, options: r.options, told: [] };
  }
  return null;
}

signup12Router.get("/signup12/later", requireRole("patient"), async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({ card: await laterCard(req.user!.id) });
});

/** "Not now": the question waits for another day. */
signup12Router.post("/signup12/later/not-now", requireRole("patient"), async (req, res) => {
  await keep({ userId: req.user!.id, clinicId: req.user!.clinicId }, { key: NOT_NOW, kind: "later", text: dayOf(new Date()), words: "" });
  res.json({ card: null });
});
