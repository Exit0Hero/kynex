import type { LocalisedText } from "@kynex/motion";

export type Lang = "en" | "hi";

/* ------------------------------------------------------------------ recorded voice */

/**
 * Recorded voice: clips made once with Google Gemini TTS, voice Fola (chosen 5 Dec 2026; see the
 * kynex-voice project, script/app-lines.ts) and served from /voice/<lang>/<id>.mp3. /voice/manifest.json maps each spoken phrase to its
 * clip. A line is played from clips when every part of it has one (e.g. "4. Keep your elbow
 * straight." = clip "4" + clip "Keep your elbow straight.").
 *
 * Fola is the ONLY voice in the app (10 Dec 2026: the phone's built-in voice, used at the start
 * and later kept as a stand-in for lines without a clip, was removed for good). A line with no
 * clip is not spoken at all: its words still show on screen, and it is listed by `unrecorded()`
 * so the clip can be recorded. Never add another voice here as a stand-in.
 */
type Manifest = Record<Lang, Record<string, string>>;
let manifest: Manifest | null = null;
let manifestLoading: Promise<void> | null = null;
const audioCache = new Map<string, HTMLAudioElement>();

/**
 * One line at a time. A line asked for while another plays waits its turn (lines are never spoken
 * over each other). Rep numbers are the exception: `speakCount` cuts short whatever is playing and
 * says the number at once, then anything still waiting carries on (5 Dec 2026, the number replaced
 * the rep beep, so it must keep up with the reps).
 */
type Job = { start: (done: () => void) => () => void };
const queue: Job[] = [];
let current: { cancel: () => void } | null = null;

function pump(): void {
  if (current) return;
  const job = queue.shift();
  if (!job) return;
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    if (current === handle) current = null;
    pump();
  };
  const handle = { cancel: () => {} };
  current = handle;
  const stop = job.start(done);
  handle.cancel = () => {
    finished = true;
    if (current === handle) current = null;
    stop();
  };
}

/** Lower-case, no punctuation or extra spaces, so small differences don't stop a match. */
export const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[.,!?।:;'"’‘“”()-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function loadManifest(): Promise<void> {
  manifestLoading ??= fetch("/voice/manifest.json")
    .then((r) => (r.ok ? (r.json() as Promise<Manifest>) : null))
    .then((m) => void (manifest = m))
    .catch(() => void (manifest = null));
  return manifestLoading;
}
void loadManifest();

/** Splits a line into known phrases, longest first from the left; null if any part has no clip. */
export function clipsFor(text: string, phrases: Record<string, string>): string[] | null {
  const words = normalise(text).split(" ").filter(Boolean);
  const out: string[] = [];
  let i = 0;
  while (i < words.length) {
    let found: string | null = null;
    for (let j = words.length; j > i; j--) {
      const id = phrases[words.slice(i, j).join(" ")];
      if (id) {
        found = id;
        i = j;
        break;
      }
    }
    if (!found) return null;
    out.push(found);
  }
  return out.length ? out : null;
}

/* Louder clips (approved 3 Dec): each clip goes through a limiter and a boost, so cues carry across
   a room without distorting. Only when the audio system is already running (after a tap); otherwise
   the clip plays at its normal level, never silently. */
let boostCtx: AudioContext | null = null;
let boostOut: AudioNode | null = null;
const boosted = new WeakSet<HTMLAudioElement>();
const BOOST = 1.8;

function boost(a: HTMLAudioElement): void {
  if (boosted.has(a)) {
    // Already routed through the boost: make sure the audio system is awake (it sleeps when the app is hidden).
    if (boostCtx && boostCtx.state !== "running") void boostCtx.resume();
    return;
  }
  if (typeof AudioContext === "undefined") return;
  try {
    if (!boostCtx) {
      boostCtx = new AudioContext();
      const limiter = boostCtx.createDynamicsCompressor();
      limiter.threshold.value = -14;
      limiter.ratio.value = 8;
      const gain = boostCtx.createGain();
      gain.gain.value = BOOST;
      limiter.connect(gain).connect(boostCtx.destination);
      boostOut = limiter;
    }
    if (boostCtx.state !== "running") {
      void boostCtx.resume();
      return;
    }
    boostCtx.createMediaElementSource(a).connect(boostOut!);
    boosted.add(a);
  } catch {
    // Not supported here: the clip plays at its normal level.
  }
}

/** Plays clips one after another; returns a function that stops them. */
function playClips(lang: Lang, ids: string[], done: () => void): () => void {
  let stopped = false;
  let current: HTMLAudioElement | null = null;
  const next = (k: number) => {
    if (stopped) return;
    if (k >= ids.length) return done();
    const src = `/voice/${lang}/${ids[k]}.mp3`;
    let a = audioCache.get(src);
    if (!a) {
      a = new Audio(src);
      a.preload = "auto";
      audioCache.set(src, a);
    }
    boost(a);
    current = a;
    a.volume = 1;
    a.currentTime = 0;
    a.onended = () => next(k + 1);
    a.onerror = () => next(k + 1);
    void a.play().catch(() => next(k + 1));
  };
  next(0);
  return () => {
    stopped = true;
    if (current) {
      current.onended = null;
      current.onerror = null;
      current.pause();
    }
  };
}

/** Lines asked for that had no Fola clip, so nobody heard them ("en: Step back a little"). */
const missing = new Set<string>();

/** The lines that were asked for but have no Fola clip yet (for recording them). */
export function unrecorded(): string[] {
  return [...missing].sort();
}

function jobFor(text: LocalisedText | string, lang: Lang): Job {
  const words = typeof text === "string" ? text : text[lang] || text.en;
  return {
    start: (done) => {
      let stop: (() => void) | null = null;
      let stopped = false;
      // Chosen when the line starts, and only once the clip list has loaded.
      const begin = () => {
        if (stopped) return;
        const ids = manifest ? clipsFor(words, manifest[lang] ?? {}) : null;
        if (ids) {
          stop = playClips(lang, ids, done);
          return;
        }
        if (manifest && !missing.has(`${lang}: ${words}`)) {
          missing.add(`${lang}: ${words}`);
          if (import.meta.env.DEV) console.warn(`[voice] no Fola clip, not spoken: ${lang}: ${words}`);
        }
        done();
      };
      if (manifest) begin();
      else void loadManifest().then(begin);
      return () => {
        stopped = true;
        stop?.();
      };
    },
  };
}

export function canSpeak(): boolean {
  return typeof Audio !== "undefined";
}

/** True while a line is still being spoken (or waiting its turn). */
export function isSpeaking(): boolean {
  return current !== null || queue.length > 0;
}

/** Says a line after anything already playing or waiting. */
export function speak(text: LocalisedText | string, lang: Lang): void {
  queue.push(jobFor(text, lang));
  pump();
}

/**
 * Says a rep number NOW: whatever is playing is cut short (its words stay on screen), and lines
 * waiting their turn follow the number. A number that comes while the previous one still plays
 * replaces it, so the voice never falls behind the reps.
 */
export function speakCount(n: number, lang: Lang): void {
  speakNow(String(n), lang);
}

/** Says a line the same way as a rep number: at once, cutting short whatever is playing. */
export function speakNow(text: LocalisedText | string, lang: Lang): void {
  current?.cancel();
  queue.unshift(jobFor(text, lang));
  pump();
}

/** True when this line has a Fola clip (false until the clip list has loaded). */
export function hasClips(text: LocalisedText, lang: Lang): boolean {
  return !!manifest && clipsFor(text[lang] || text.en, manifest[lang] ?? {}) !== null;
}

export function stopSpeaking(): void {
  queue.length = 0;
  current?.cancel();
}
