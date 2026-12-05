import type { LocalisedText } from "@kynex/motion";

export type Lang = "en" | "hi";

const LOCALE: Record<Lang, string> = { en: "en-IN", hi: "hi-IN" };

/* ------------------------------------------------------------------ recorded voice */

/**
 * Recorded voice: clips made once with Google Gemini TTS, voice Fola (chosen 5 Dec 2026; see the
 * kynex-voice project, script/app-lines.ts) and served from /voice/<lang>/<id>.mp3. /voice/manifest.json maps each spoken phrase to its
 * clip. A line is played from clips when every part of it has one (e.g. "4. Keep your elbow
 * straight." = clip "4" + clip "Keep your elbow straight."); otherwise the phone's own voice
 * says it, so nothing is ever silent.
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

/** Says a line with the phone's own voice (when a line has no recorded clips). */
function phoneSays(words: string, lang: Lang, done: () => void): () => void {
  if (!("speechSynthesis" in window)) {
    done();
    return () => {};
  }
  const u = new SpeechSynthesisUtterance(words);
  u.lang = LOCALE[lang];
  const voice = pickVoice(lang);
  if (voice) u.voice = voice;
  u.rate = lang === "hi" ? 0.95 : 1;
  u.volume = 1;
  // Some browsers never report the end of a line: move on after a generous time anyway.
  const guard = setTimeout(done, 2500 + words.length * 120);
  u.onend = u.onerror = () => {
    clearTimeout(guard);
    done();
  };
  window.speechSynthesis.speak(u);
  return () => {
    clearTimeout(guard);
    u.onend = u.onerror = null;
    window.speechSynthesis.cancel();
  };
}

function jobFor(text: LocalisedText | string, lang: Lang): Job {
  const words = typeof text === "string" ? text : text[lang] || text.en;
  return {
    start: (done) => {
      // Chosen when the line starts, so a line asked for before the clip list loaded still uses clips.
      const ids = manifest ? clipsFor(words, manifest[lang] ?? {}) : null;
      return ids ? playClips(lang, ids, done) : phoneSays(words, lang, done);
    },
  };
}

/* ------------------------------------------------------------------ phone voice (fallback) */

/** Picks the most natural voice the device offers (Edge and Chrome "Natural" / Google voices). */
function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  if (!("speechSynthesis" in window)) return undefined;
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
  const score = (v: SpeechSynthesisVoice) =>
    (/natural/i.test(v.name) ? 8 : 0) +
    (/online|google/i.test(v.name) ? 4 : 0) +
    (v.lang.toLowerCase() === LOCALE[lang].toLowerCase() ? 2 : 0) +
    (/female|neerja|swara|heera/i.test(v.name) ? 1 : 0);
  return voices.sort((a, b) => score(b) - score(a))[0];
}

export function canSpeak(): boolean {
  return "speechSynthesis" in window || typeof Audio !== "undefined";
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
  current?.cancel();
  queue.unshift(jobFor(String(n), lang));
  pump();
}

export function stopSpeaking(): void {
  queue.length = 0;
  current?.cancel();
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();
}

// Some browsers load their voice list late; asking early makes the first line use the right voice.
if ("speechSynthesis" in window) window.speechSynthesis.getVoices();
