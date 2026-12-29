/**
 * The sign-up with the project head's 12 questions (approved 23 Dec 2026): the app's calls to the Kynex server.
 * The questions, their choices and the safety rules live on the server (artifacts/api-server/src/questionnaire/twelve.ts).
 */
export type Id12 = "s1" | "s2" | "s3" | "s4" | "s5" | "s6" | "s7" | "s8" | "s9" | "s10" | "s11" | "s12";

/** One place that hurts, as question 1 keeps it. */
export interface Hurt {
  place: string;
  spot?: string;
  level?: string;
}

export interface Q12 {
  id: Id12;
  n: number;
  prompt: string;
  kind: "places" | "one" | "many";
  options: string[];
  groups: { title: string; options: string[] }[];
  none: string | null;
  /** "Something else": one answer may be the patient's own words, saved as { other }. */
  other: boolean;
  safety: boolean;
}

export type Gender = "female" | "male" | "other" | "prefer_not_to_say";
interface Range {
  min: number;
  max: number;
}
export interface About {
  gender: Gender | null;
  age: number | null;
  ageKnown: boolean;
  heightCm: number | "unknown" | null;
  weightKg: number | "unknown" | null;
  ranges: { age: Range; heightCm: Range; weightKg: Range };
}

export interface State12 {
  version: number;
  /** The questions that are asked, numbered in the order they are asked. */
  questions: Q12[];
  /** The safety questions while they are switched off (server: safetyAsked), and whether one was answered before that. */
  notAsked: (Q12 & { answered: boolean })[];
  answers: Partial<Record<Id12, unknown>>;
  next: Id12 | null;
  about: About;
  aboutDone: boolean;
  /** "Where do you live?" is answered (components/centres/LocationStep.tsx). */
  placeDone: boolean;
  /** How long, as the patient said it ("more than 6 years"). Null: picked from the choices. */
  howLong: string | null;
  /** Which leg or arm the patient named, and how far down. */
  spread: Spread | null;
  /** "Does it go down your leg?": the answer, or what was already said (`done` false). Null: the pain is not in the back. */
  leg: Leg | null;
  /** Question 1 is answered and the leg question is still to ask. */
  legAsk: boolean;
  /** The safety signs they mentioned, each with its line. Nothing is answered from these. */
  told: { line: string; sign: string }[];
  /** The same thing marked as making the pain worse and better: asked once. */
  clash: { worse: string; better: string } | null;
  stop: { questionId: string; kind: string } | null;
  done: boolean;
}

/** The answer to the leg question. */
export interface Leg {
  which: "left" | "right" | "both" | "none" | null;
  far: "buttock" | "thigh" | "knee" | "foot" | null;
  done: boolean;
}
export interface Spread {
  limb: "leg" | "arm";
  side: "left" | "right" | "both" | null;
  /** The leg or arm itself was named; false: only the foot or the hand. */
  whole: boolean;
  /** It goes to the foot, or the hand. */
  end: boolean;
  /** How far down a leg, when it was named and is not the foot. */
  far?: "buttock" | "thigh" | "knee";
  feels: ("numb" | "tingling" | "weak" | "pain")[];
}
/** For each line of a safety question: tapped, or spoken. */
export type How = Record<string, "tap" | "voice">;

export interface Heard12 {
  state: State12;
  heard: {
    keys: string[];
    ack: string;
    /** Something was kept (a leg, a sign) even where the question just asked is still open. */
    noted: boolean;
    /** Two answers were heard where only one fits. Neither is saved: the patient says which is closer. */
    closer: { id: Id12; options: string[] } | null;
    /** After "Is there anything else?": the patient has nothing to add. */
    done: boolean;
  };
}

/** A question the app asks later, on Home: one of the published sheet's questions. */
export interface LaterCard {
  id: string;
  prompt: string;
  answerType: string;
  options: string[];
}

async function call<T>(path: string, method: "GET" | "POST" | "PUT" | "DELETE", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error("Can't reach Kynex. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string; missing?: string };
  if (!res.ok) throw Object.assign(new Error(data.error ?? "Something went wrong. Please try again."), { missing: data.missing });
  return data;
}

export const KEY12 = ["signup12"] as const;
export const LATER_KEY = ["signup12-later"] as const;
export const fetch12 = () => call<State12>("/signup12", "GET");
export const saveAbout = (about: Partial<Pick<About, "gender" | "age" | "heightCm" | "weightKg">>) => call<State12>("/signup12/about", "PUT", about);
export const save12 = (id: Id12, value: unknown, how?: How) => call<State12>(`/signup12/answers/${id}`, "PUT", { value, how });
/** While talking, question 1 is kept place by place, before the exact spot and how bad it is. */
export const keepPlaces = (hurts: Hurt[]) => call<State12>("/signup12/answers/s1", "PUT", { value: hurts, partial: true });
export const saveLeg = (leg: Leg) => call<State12>("/signup12/leg", "PUT", leg);
export const dropSpread = () => call<State12>("/signup12/spread", "DELETE");
export const settleClash = (answer: "worse" | "better" | "both") => call<State12>("/signup12/clash", "PUT", { answer });
/** `more`: Kynex has just asked "Is there anything else?". `focus`: what Kynex has just asked. `labels`: its choices as they read on the screen, so a reply in those words is understood. */
export const said12 = (text: string, lang: "en" | "hi", focus?: string, labels?: Record<string, string>, more = false) => call<Heard12>("/signup12/said", "POST", { text, lang, focus, labels, more });
export const finish12 = () => call<State12>("/signup12/finish", "POST");
export const fetchLater = () => call<{ card: LaterCard | null }>("/signup12/later", "GET");
export const laterNotNow = () => call<{ card: null }>("/signup12/later/not-now", "POST");
/** Answers a later question: it is one of the published sheet's questions, so it is saved where those are. */
export const answerLater = (id: string, value: unknown) => call<unknown>(`/questionnaire/answers/${id}`, "PUT", { value });
