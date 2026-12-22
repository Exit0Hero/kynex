import type { WakeListener } from "./wake.ts";

/**
 * The quiet microphone for "Hey Kynex" (17 Dec 2026). It only runs while the assistant is OFF: the moment the
 * assistant opens its own microphone this one is closed, so the two never share a phone's microphone.
 *
 * Sound goes straight to the listener on the phone (lib/assistant/wake.ts). Nothing is recorded, stored or sent;
 * the only thing that comes out is "heard its name". Whether it may be opened at all is the caller's decision
 * (components/next/Assistant.tsx): only for someone who has already said yes to the microphone for Kynex.
 *
 * 22 Dec 2026: it must come back by itself (project head: "Hey Kynex" was not being triggered). So it says why a
 * start did not work, notices when the phone takes the microphone away or quietly cuts it, and tells the caller.
 */

/** "on": listening. "refused": the person or the phone said no. "failed": not this time; trying again later is fine. */
export type WakeMicStart = "on" | "refused" | "failed";

/** No sound for this long from an open microphone means the phone has cut it (a call, another app, the lock screen). */
const STALL_MS = 5000;

export class WakeMic {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private silent: GainNode | null = null;
  private starting = false;
  /** Bumped by stop(), so a start that is still waiting for the phone gives up. */
  private generation = 0;
  private lastSound = 0;
  private mutedSince = 0;

  /** The phone took the microphone away while it was open. The caller may start it again. */
  onLost: () => void = () => {};

  constructor(private listener: WakeListener) {}

  get running(): boolean {
    return this.node !== null || this.starting;
  }

  /** Open, but the phone has stopped giving it sound. The caller should stop it and start it again. */
  get stalled(): boolean {
    if (this.node === null) return false;
    const now = performance.now();
    return now - this.lastSound > STALL_MS || (this.mutedSince > 0 && now - this.mutedSince > STALL_MS);
  }

  async start(): Promise<WakeMicStart> {
    if (this.running) return "on";
    if (typeof AudioContext === "undefined" || !navigator.mediaDevices?.getUserMedia) return "failed";
    this.starting = true;
    const mine = ++this.generation;
    const stale = () => mine !== this.generation;
    // The microphone first, the sound engine second: a phone starts a page's sound engine without a touch only
    // while that page has the microphone open, and this has to restart after a call or a video with no touch.
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (err) {
      if (stale()) return "failed";
      this.starting = false;
      const name = err instanceof DOMException ? err.name : "";
      return name === "NotAllowedError" || name === "SecurityError" ? "refused" : "failed";
    }
    if (stale()) {
      stream.getTracks().forEach((t) => t.stop());
      return "failed";
    }
    this.stream = stream;
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1500))]);
      if (stale()) return "failed";
      if (ctx.state !== "running") throw new Error("not running");
      await ctx.audioWorklet.addModule("/talk-audio/mic-worklet.js");
      if (stale()) return "failed";
      const source = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, "kynex-mic-capture");
      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        this.lastSound = performance.now();
        this.listener.feed(e.data, ctx.sampleRate);
      };
      // The worklet has to be connected to run, but it stays silent.
      const silent = ctx.createGain();
      silent.gain.value = 0;
      source.connect(node);
      node.connect(silent);
      silent.connect(ctx.destination);
      const track = stream.getAudioTracks()[0];
      if (track) {
        track.addEventListener("ended", () => {
          if (stale()) return;
          this.release();
          this.onLost();
        });
        track.addEventListener("mute", () => {
          if (!stale()) this.mutedSince = performance.now();
        });
        track.addEventListener("unmute", () => {
          if (!stale()) this.mutedSince = 0;
        });
        this.mutedSince = track.muted ? performance.now() : 0;
      }
      this.source = source;
      this.node = node;
      this.silent = silent;
      this.lastSound = performance.now();
      this.starting = false;
      return "on";
    } catch {
      if (stale()) return "failed";
      this.starting = false;
      this.release();
      return "failed";
    }
  }

  /** Closes the microphone (the assistant is taking it, the app is put away, or the switch is off). */
  stop(): void {
    this.generation++;
    this.starting = false;
    this.release();
  }

  private release(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    if (this.node) this.node.port.onmessage = null;
    this.node?.disconnect();
    this.source?.disconnect();
    this.silent?.disconnect();
    this.node = null;
    this.source = null;
    this.silent = null;
    this.mutedSince = 0;
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
