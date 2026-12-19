/**
 * The words Kynex listens for: "Hey Kynex" and "Hi Kynex" (D-101; the project head, 17 Dec 2026: it must work across
 * the whole app).
 *
 * The listener is a small speech model that matches sounds, not spellings, so each wake word is given in a few
 * spellings that sound the way people really say "Kynex" ("KY-nex", "KIN-ex", "KAI-nex"). Any of them wakes Kynex.
 * Each spelling is written as the pieces (BPE tokens) the model knows, made once with the model's own bpe.model:
 * text in, pieces out (e.g. "HEY KYNEX" gives ▁HE Y ▁K Y NE X). See NOTICE.txt in public/wake.
 *
 * Tuned with computer voices only; it has NOT been tried with real voices: the numbers below need retuning on real
 * phones and accents. 18 Dec 2026 (13 computer voices, 7 of them Gemini voices in Indian, British, American and
 * Australian English plus David and Zira at three speeds, all given at 48 kHz like a phone; 39 "Hey Kynex", 39 "Hi Kynex"
 * and 141 other sentences such as "hi there", "hey Siri", "hi Kate, next exercise"):
 *   before (one setting for both words, boost 2, threshold 0.1): Hey 87%, Hi 56%, false wakes 0 of 141
 *   after  (Hey boost 4 / threshold 0.03, Hi boost 3 / threshold 0.04): Hey 90%, Hi 85%, false wakes 0 of 141
 * The same after-setting in quiet speech (30% volume): Hey 87%, Hi 79%, 1 false wake ("hi Kate, next exercise please");
 * with steady background noise: Hey 82%, Hi 67%, 1 false wake. "Hi" is the weaker word because it is short.
 */
export const HEY_BOOST = 4.0;
export const HEY_THRESHOLD = 0.03;
export const HI_BOOST = 3.0;
export const HI_THRESHOLD = 0.04;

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
  { label: "hey", matches: HEY.map((tokens) => ({ tokens })), score: HEY_BOOST, threshold: HEY_THRESHOLD },
  { label: "hi", matches: HI.map((tokens) => ({ tokens })), score: HI_BOOST, threshold: HI_THRESHOLD },
];
