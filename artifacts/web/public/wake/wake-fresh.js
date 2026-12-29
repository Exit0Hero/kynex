/*
 * Keeps the "Hey Kynex" listener fresh (22 Dec 2026).
 *
 * Found on 22 Dec 2026, when the project head reported that "Hey Kynex" was not being triggered: the listener hears
 * its name best in the first seconds after it starts, and whether it catches a phrase also depends on where the
 * phrase happens to fall in its stream. Left running as one listener, as it was in the app, it missed many phrases
 * that it hears when just started. Every earlier test restarted it before each phrase, so this did not show.
 *
 * The repair: run a few listeners side by side and restart each in turn, so one of them has always been started in
 * the last couple of seconds and a whole "Hey Kynex" always fits inside one listener's fresh stretch. Any of them
 * hearing the name counts. Measured with 108 spoken phrases and 96 other sentences placed 5 to 25 seconds apart in
 * 65 minutes of continuous sound (computer voices only; real voices still to be tried):
 *                                              quiet room     digital silence   false wakes
 *   one listener, never restarted (before):    85 of 108      77 of 108         0 of 96
 *   two listeners, each restarted every 6 s:   96 of 108      88 of 108         0 of 96
 *   three listeners, each restarted every 6 s: 102 of 108     101 of 108        0 of 96
 *   (two listeners every 4 s were worse than every 6 s: a shorter stretch cuts phrases in half.)
 *
 * Each listener costs the phone the same work again, so if the phone cannot keep up for several seconds on end,
 * listeners are dropped one by one (never below one, which is how it worked before), and brought back one by one
 * once the phone has had it easy for a minute. A single hiccup does not count.
 *
 * Used by wake-worker.js (the app) and by src/lib/assistant/wake.test.ts (the checks), so both run the same code.
 */

/** How many listeners run side by side. */
export const LISTENERS = 3;
/** Each listener is restarted after this many seconds of sound. */
export const RESTART_SECONDS = 6;
/** Listening may use at most this share of real time; held above it, one listener is dropped. */
export const BUSY_SHARE = 0.5;
/** Seconds of sound before the number of listeners may go down again, and before one may come back. */
export const DROP_AFTER_SECONDS = 5;
export const RETURN_AFTER_SECONDS = 60;

/**
 * `make` builds one listener: an object with processAudio(samples, rate) -> [{label}], reset() and dispose().
 * Returns one object with the same three calls, plus `count` (how many listeners are running now).
 * `clock` gives the time in milliseconds (a parameter so the checks can pretend the phone is slow).
 */
export function createFreshListeners(make, count = LISTENERS, seconds = RESTART_SECONDS, clock = () => performance.now()) {
  const listeners = [];
  for (let i = 0; i < count; i++) listeners.push(make());
  // Spread evenly: with three listeners and 6 seconds, they restart 2 seconds apart.
  const spread = () => listeners.map((_, i) => (i * seconds) / listeners.length);
  let age = spread();
  let busy = 0; // the share of real time spent listening, smoothed
  let settled = 0; // seconds of sound since the number of listeners last changed
  return {
    get count() {
      return listeners.length;
    },
    processAudio(samples, rate) {
      const length = samples.length / rate;
      const started = clock();
      const hits = [];
      for (let i = 0; i < listeners.length; i++) {
        if (age[i] >= seconds) {
          listeners[i].reset();
          age[i] = 0;
        }
        for (const hit of listeners[i].processAudio(samples, rate)) hits.push(hit);
        age[i] += length;
      }
      // A phone that cannot keep up would fall behind and hear late: give it less to do. One slow block (the
      // phone was busy for a moment) counts for little: only a steady overload brings the share over the line.
      if (length > 0) busy += (Math.min(2, (clock() - started) / 1000 / length) - busy) * 0.02;
      settled += length;
      if (busy > BUSY_SHARE && settled > DROP_AFTER_SECONDS && listeners.length > 1) {
        listeners.pop().dispose();
        age.pop();
        busy *= listeners.length / (listeners.length + 1);
        settled = 0;
      } else if (listeners.length < count && settled > RETURN_AFTER_SECONDS && busy * (listeners.length + 1) < BUSY_SHARE * listeners.length * 0.6) {
        // Easy going for a minute, with room to spare for one more: bring a listener back.
        listeners.push(make());
        age.push(0);
        settled = 0;
      }
      return hits;
    },
    /** Forget everything heard so far (after a pause, so sound from before cannot complete a wake word). */
    reset() {
      for (const l of listeners) l.reset();
      age = spread();
    },
    dispose() {
      for (const l of listeners) l.dispose();
    },
  };
}
