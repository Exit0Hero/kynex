import { WAKE_ENTRIES, type WakeWord } from "./wake-keywords.ts";

/**
 * Listens for "Hey Kynex" / "Hi Kynex" (17 Dec 2026). The project head approved the drawings on 17 Dec: on for
 * every signed-in person, with an Account switch to turn it off; no dot and no hint on the button.
 *
 * How it works: a small speech model that only looks for those words runs on the phone itself, in a worker (see
 * public/wake/). Nothing is recorded, stored or sent: sound goes in, and the only thing that comes out is "heard it".
 * It is given microphone sound by lib/assistant/wake-mic.ts, which is open only while the assistant is off and only
 * for someone who has said yes to the microphone for Kynex. Inside the worker a few listeners are restarted in turn
 * so that one is always fresh (public/wake/wake-fresh.js, 22 Dec 2026). The listener files (about 17.5 MB, about 7 MB on the wire, 5 MB of it the model) are fetched once, only when the
 * wake word is switched on, and kept by the browser.
 *
 * The caller must keep it quiet while Kynex or an exercise voice is playing (call pause(), then resume()): otherwise
 * Kynex could wake itself by hearing its own voice (the iPhone problem found on 12 Dec).
 */

export type WakeStatus = "off" | "loading" | "listening" | "paused" | "error";

export interface WakeHeard {
  word: WakeWord;
}

/** After one wake, ignore another for this long (one "Hey Kynex" can match two spellings). */
const COOLDOWN_MS = 1500;

/**
 * If the listener could not load or stopped (a weak connection while its files come down, the phone short of memory),
 * it starts itself again after these waits, so "Hey Kynex" comes back without the app being reopened (22 Dec 2026).
 */
const RETRY_MS = [5_000, 15_000, 60_000, 60_000, 60_000];

export class WakeListener {
  private worker: Worker | null = null;
  private state: WakeStatus = "off";
  private lastWake = -Infinity;
  private base: string;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private tries = 0;
  /** How many listeners the phone is running side by side right now (fewer on a phone that cannot keep up). */
  listeners = 0;

  /** Called when it hears its name. */
  onWake: (heard: WakeHeard) => void = () => {};
  /** Called whenever the status changes (the green dot on the button follows this). */
  onStatus: (status: WakeStatus, detail?: string) => void = () => {};

  constructor(base = "/wake/") {
    this.base = base.endsWith("/") ? base : `${base}/`;
  }

  get status(): WakeStatus {
    return this.state;
  }

  private set(status: WakeStatus, detail?: string): void {
    if (this.state === status && !detail) return;
    this.state = status;
    this.onStatus(status, detail);
  }

  /** Loads the model and starts listening. Safe to call twice. */
  start(): void {
    if (this.worker) return;
    clearTimeout(this.retry);
    if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") {
      this.set("error", "This browser can't listen for its name.");
      return;
    }
    this.set("loading");
    let worker: Worker;
    try {
      worker = new Worker(`${this.base}wake-worker.js`, { type: "module" });
    } catch {
      this.set("error", "The listener couldn't start.");
      return;
    }
    this.worker = worker;
    worker.onmessage = (e: MessageEvent<{ type: string; keyword?: string; message?: string; count?: number }>) => {
      const m = e.data;
      if (m.type === "listeners") {
        this.listeners = m.count ?? 0;
        return;
      }
      if (m.type === "ready") {
        this.tries = 0;
        this.set("listening");
      } else if (m.type === "wake" && (m.keyword === "hey" || m.keyword === "hi") && this.state === "listening") {
        const now = performance.now();
        if (now - this.lastWake < COOLDOWN_MS) return;
        this.lastWake = now;
        this.onWake({ word: m.keyword });
      } else if (m.type === "error") {
        this.failed(m.message ?? "The listener stopped.");
      }
    };
    worker.onerror = () => this.failed("The listener stopped.");
    worker.postMessage({ type: "init", keywords: WAKE_ENTRIES });
  }

  /**
   * Gives it a block of microphone sound (mono, -1 to 1, at `rate` Hz). The block is handed over to the listener:
   * do not use it afterwards. Dropped while loading or paused.
   */
  feed(samples: Float32Array, rate: number): void {
    if (this.state !== "listening" || !this.worker) return;
    this.worker.postMessage({ type: "audio", samples, rate }, [samples.buffer]);
  }

  /** Kynex or an exercise voice is speaking: stop listening so it can't hear itself. */
  pause(): void {
    if (this.state !== "listening" || !this.worker) return;
    this.worker.postMessage({ type: "pause" });
    this.set("paused");
  }

  /** Listens again. Sound from before is forgotten. */
  resume(): void {
    if (this.state !== "paused" || !this.worker) return;
    this.worker.postMessage({ type: "resume" });
    this.set("listening");
  }

  /** It broke: free it, then try again by itself a few times. */
  private failed(detail: string): void {
    this.stop();
    this.set("error", detail);
    const wait = RETRY_MS[this.tries];
    if (wait === undefined) return;
    this.tries++;
    this.retry = setTimeout(() => this.start(), wait);
  }

  /** Stops for good and frees the memory (the Account switch, or the app closing). */
  stop(): void {
    clearTimeout(this.retry);
    this.worker?.postMessage({ type: "stop" });
    this.worker?.terminate();
    this.worker = null;
    this.set("off");
  }
}
