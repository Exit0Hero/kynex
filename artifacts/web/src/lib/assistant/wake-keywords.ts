/**
 * The words Kynex listens for: "Hey Kynex" and "Hi Kynex" (D-101; the project head, 17 Dec 2026: it must work across
 * the whole app).
 *
 * The listener is a small speech model that matches sounds, not spellings, so each wake word is given in a few
 * spellings that sound the way people really say "Kynex" ("KY-nex", "KIN-ex", "KAI-nex"). Any of them wakes Kynex.
 * Each spelling is written as the pieces (BPE tokens) the model knows, made once with the model's own bpe.model:
 * text in, pieces out (e.g. "HEY KYNEX" gives ▁HE Y ▁K Y NE X). See NOTICE.txt in public/wake.
 *
 * Tuned on 17 Dec 2026 with computer voices only (28 of 30 spoken wake words heard, 0 false wakes in 74 other
 * sentences). It has NOT been tried with real voices: the numbers below need retuning on real phones and accents.
 */
export const WAKE_BOOST = 2.0;
export const WAKE_THRESHOLD = 0.1;

export type WakeWord = "hey" | "hi";

const HEY: string[][] = [
  ["▁HE", "Y", "▁K", "Y", "NE", "X"],
  ["▁HE", "Y", "▁K", "IN", "E", "X"],
  ["▁HE", "Y", "▁K", "IN", "E", "K", "S"],
  ["▁HE", "Y", "▁K", "A", "I", "▁NE", "X"],
];
const HI: string[][] = [
  ["▁HI", "▁K", "Y", "NE", "X"],
  ["▁HI", "▁K", "IN", "E", "X"],
  ["▁HI", "▁K", "IN", "E", "K", "S"],
  ["▁HI", "▁K", "A", "I", "▁NE", "X"],
];

export interface WakeEntry {
  label: WakeWord;
  matches: Array<{ tokens: string[] }>;
  score: number;
  threshold: number;
}

/** What the listener is given: one entry per wake word, each with its spellings. */
export const WAKE_ENTRIES: WakeEntry[] = [
  { label: "hey", matches: HEY.map((tokens) => ({ tokens })), score: WAKE_BOOST, threshold: WAKE_THRESHOLD },
  { label: "hi", matches: HI.map((tokens) => ({ tokens })), score: WAKE_BOOST, threshold: WAKE_THRESHOLD },
];
