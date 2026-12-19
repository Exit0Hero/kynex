import type { WakeListener } from "./wake.ts";

/**
 * The quiet microphone for "Hey Kynex" (17 Dec 2026). It only runs while the assistant is OFF: the moment the
 * assistant opens its own microphone this one is closed, so the two never share a phone's microphone.
 *
 * Sound goes straight to the listener on the phone (lib/assistant/wake.ts). Nothing is recorded, stored or sent;
 * the only thing that comes out is "heard its name". It never asks the phone for permission by itself: the caller
 * starts it only when the patient has already allowed the microphone for Kynex.
 */
export class WakeMic {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private silent: GainNode | null = null;
  private starting = false;
  /** Bumped by stop(), so a start that is still waiting for the phone gives up. */
  private generation = 0;

  constructor(private listener: WakeListener) {}

  get running(): boolean {
    return this.node !== null || this.starting;
  }

  /** True when the microphone is open and the sound is flowing. False: not allowed, not available, or the phone wants a touch first. */
  async start(): Promise<boolean> {
    if (this.running) return true;
    if (typeof AudioContext === "undefined" || !navigator.mediaDevices?.getUserMedia) return false;
    this.starting = true;
    const mine = ++this.generation;
    const stale = () => mine !== this.generation;
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      // A phone lets a page start sound only after a touch; without one the context stays suspended.
      await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1500))]);
      if (stale() || ctx.state !== "running") throw new Error("not running");
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
      if (stale()) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error("stopped");
      }
      this.stream = stream;
      await ctx.audioWorklet.addModule("/talk-audio/mic-worklet.js");
      if (stale()) throw new Error("stopped");
      const source = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, "kynex-mic-capture");
      node.port.onmessage = (e: MessageEvent<Float32Array>) => this.listener.feed(e.data, ctx.sampleRate);
      // The worklet has to be connected to run, but it stays silent.
      const silent = ctx.createGain();
      silent.gain.value = 0;
      source.connect(node);
      node.connect(silent);
      silent.connect(ctx.destination);
      this.source = source;
      this.node = node;
      this.silent = silent;
      this.starting = false;
      return true;
    } catch {
      this.starting = false;
      if (mine === this.generation) this.release();
      return false;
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
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
