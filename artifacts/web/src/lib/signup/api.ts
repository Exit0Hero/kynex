import type { QuestionnaireState } from "@kynex/api-client-react";

/**
 * The sign-up conversation's calls to the Kynex server (approved 23 Dec 2026). The patient's own words, spoken or
 * typed, go to one place to be understood, so the two can never disagree.
 */
export interface SaidRow {
  /** How it reads in the patient's words ("6 years"). Empty: the choice's own wording is shown. */
  text: string;
  /** The patient's own words it came from. Empty when they picked it by touch. */
  words: string;
}
export interface Extra {
  key: string;
  text: string;
  words: string;
}
export interface Unsure {
  id: string;
  /** The word as the patient said it. */
  words: string;
  /** What Kynex took it to be. */
  text: string;
  about: string;
}
export interface SignupProfile {
  said: Record<string, SaidRow>;
  extras: Extra[];
  unsure: Unsure[];
}
export interface Heard {
  /** The question ids and extra keys these words filled. */
  keys: string[];
  /** One short line that shows the words were understood. */
  ack: string;
  by: "rules" | "ai";
}
export interface Understood {
  state: QuestionnaireState;
  profile: SignupProfile;
  heard: Heard;
}

export const PROFILE_KEY = ["signup-profile"] as const;
export const NO_PROFILE: SignupProfile = { said: {}, extras: [], unsure: [] };

async function call<T>(path: string, method: "GET" | "POST" | "PUT", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new Error("Can't reach Kynex. Check your connection and try again.");
  }
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? "Something went wrong. Please try again.");
  return data;
}

export const MODE_KEY = ["signup-mode"] as const;
/** Which sign-up the server has switched on: "twelve" (the 12 questions), "classic" (as before) or "conversation". */
export const fetchMode = () => call<{ mode?: "twelve" | "classic" | "conversation"; conversation: boolean }>("/questionnaire/mode", "GET");
export const fetchProfile = () => call<SignupProfile>("/questionnaire/profile", "GET");
/**
 * `focus`: the question Kynex has just asked, so a short reply ("yes", "sometimes", "6") is taken as its answer.
 * `labels`: that question's choices as they read on the screen, so a reply in those words (the Hindi) is understood.
 */
export const understand = (text: string, lang: "en" | "hi", focus?: string, labels?: Record<string, string>) => call<Understood>("/questionnaire/understand", "POST", { text, lang, focus, labels });
export const answerUnsure = (id: string, yes: boolean) => call<SignupProfile>(`/questionnaire/profile/unsure/${id}`, "POST", { yes });
/** Empty text removes it. */
export const saveExtra = (key: string, text: string) => call<SignupProfile>(`/questionnaire/profile/extra/${key}`, "PUT", { text });
