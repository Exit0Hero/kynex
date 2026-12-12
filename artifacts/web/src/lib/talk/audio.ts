/**
 * Sound in and out for "Talk to Kynex".
 *
 * In: the microphone, with the browser's own echo removal and light noise reduction
 * (strong noise removal before speech recognition tends to make it hear worse), turned
 * into the format the voice service wants (16 kHz, 16-bit).
 * Out: the voice service's speech (24 kHz, 16-bit) played without gaps, and stopped at
 * once when the patient starts talking over it.
 *
 * The microphone is kept from hearing the voice coming out of the loudspeaker: see echo.ts.
 */
import { EchoGuard, echoMode, isApplePhone, TAIL_MS } from "./echo.ts";

const MIC_RATE = 16_000;
const VOICE_RATE = 24_000;

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) binary += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(binary);
}

function fromBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Brings a block of microphone samples down to 16 kHz by averaging, and packs it as 16-bit. */
function to16k(block: Float32Array, fromRate: number): Uint8Array {
  const ratio = fromRate / MIC_RATE;
  const length = Math.floor(block.length / ratio);
  const out = new DataView(new ArrayBuffer(length * 2));
  for (let i = 0; i < length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(block.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) sum += block[j]!;
    const sample = Math.max(-1, Math.min(1, sum / (end - start)));
    out.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return new Uint8Array(out.buffer);
}

/**
 * One sound output for the whole visit. Phones only let a page make sound after a touch, and the page stays
 * allowed once it has been; keeping the same output lets the assistant speak first when Home opens.
 */
let shared: AudioContext | null = null;

/** Call from any touch: from then on this page may speak. */
export function allowSound(): void {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!shared || shared.state === "closed") shared = new Ctx();
    if (shared.state !== "running") void shared.resume().catch(() => {});
  } catch {
    shared = null;
  }
}

export const soundAllowed = (): boolean => shared?.state === "running";

/** Tells an iPhone what the page is doing with sound, so it uses its own echo removal while the microphone is on. */
function soundSession(type: "play-and-record" | "auto"): void {
  const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  try {
    if (s) s.type = type;
  } catch {
    /* an older iPhone */
  }
}

export class TalkAudio {
  private ctx: AudioContext | null = null;
  private nodes: AudioNode[] = [];
  private guard = new EchoGuard();
  /** From the first sound of an answer until the service says the answer is over. */
  private turnOpen = false;
  private lastSoundAt = -Infinity;
  private mic: MediaStream | null = null;
  private micNode: AudioWorkletNode | null = null;
  private outGain: GainNode | null = null;
  private playing = new Set<AudioBufferSourceNode>();
  private nextAt = 0;
  private micLevel = 0;
  private voiceLevel = 0;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;
  muted = false;

  /** Called with each block of microphone sound, ready to send. */
  onMicAudio: (base64: string) => void = () => {};
  /** Called when Kynex starts or stops being heard. */
  onSpeaking: (speaking: boolean) => void = () => {};

  /** Must be called from a tap (browsers only allow sound after one). */
  async start(): Promise<void> {
    allowSound();
    if (!shared) throw new Error("Sound isn't available in this browser.");
    this.ctx = shared;
    // Without a touch first, a phone never answers this request, so don't wait for ever.
    await Promise.race([this.ctx.resume(), new Promise((r) => setTimeout(r, 1500))]);
    if (this.ctx.state !== "running") throw new Error("Tap the button to start the voice.");
    this.outGain = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);
    this.outGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    this.nodes.push(this.outGain, this.analyser);
  }

  /** The assistant is talking, or was a moment ago: the sound may still be in the room. */
  private get speakingNow(): boolean {
    if (this.playing.size > 0) return true;
    // Between two pieces of one answer there can be a short gap; the answer is not over yet.
    return performance.now() - this.lastSoundAt < (this.turnOpen ? 2500 : TAIL_MS);
  }

  /** The service has finished this answer. What is still queued keeps playing, and keeps the microphone closed. */
  endTurn(): void {
    this.turnOpen = false;
  }

  /** The patient can talk over the assistant (earphones); otherwise they wait, or tap to answer. */
  get canTalkOver(): boolean {
    return this.guard.mode !== "closed";
  }

  /** Turns the microphone on. Returns false (and the reason) if the patient or the device says no. */
  async startMic(): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (!this.ctx) return { ok: false, reason: "Sound isn't ready." };
    if (!navigator.mediaDevices?.getUserMedia) return { ok: false, reason: "This browser can't use the microphone here." };
    soundSession("play-and-record");
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (err) {
      soundSession("auto");
      const name = err instanceof DOMException ? err.name : "";
      return { ok: false, reason: name === "NotAllowedError" ? "Microphone access was not allowed." : "No microphone was found." };
    }
    try {
      await this.ctx.audioWorklet.addModule("/talk-audio/mic-worklet.js");
    } catch {
      this.stopMic();
      return { ok: false, reason: "The microphone couldn't be started in this browser." };
    }
    // Turning the microphone on can pause the sound on an iPhone.
    if (this.ctx.state !== "running") void this.ctx.resume().catch(() => {});
    this.guard.mode = echoMode(this.mic.getAudioTracks()[0]?.label ?? "", isApplePhone(navigator.userAgent, navigator.maxTouchPoints));
    const source = this.ctx.createMediaStreamSource(this.mic);
    this.micNode = new AudioWorkletNode(this.ctx, "kynex-mic-capture");
    const rate = this.ctx.sampleRate;
    this.micNode.port.onmessage = (e: MessageEvent<Float32Array>) => {
      const block = e.data;
      let peak = 0;
      for (let i = 0; i < block.length; i += 8) peak = Math.max(peak, Math.abs(block[i]!));
      const heard = !this.muted && this.guard.allow(this.speakingNow, peak);
      this.micLevel = heard ? peak : 0;
      if (this.muted) return;
      // While it is kept from hearing, the service gets silence, so it still knows when the patient stopped.
      if (!heard) block.fill(0);
      this.onMicAudio(toBase64(to16k(block, rate)));
    };
    // The worklet has to be connected to run, but must stay silent (no echo of the patient's own voice).
    const silent = this.ctx.createGain();
    silent.gain.value = 0;
    source.connect(this.micNode);
    this.micNode.connect(silent);
    silent.connect(this.ctx.destination);
    this.nodes.push(source, silent);
    return { ok: true };
  }

  get hasMic(): boolean {
    return this.micNode !== null;
  }

  /** Plays a piece of Kynex's speech straight after the previous piece. */
  play(base64: string): void {
    if (!this.ctx || !this.outGain) return;
    const bytes = fromBase64(base64);
    const samples = Math.floor(bytes.length / 2);
    if (samples === 0) return;
    this.turnOpen = true;
    const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2);
    const buffer = this.ctx.createBuffer(1, samples, VOICE_RATE);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < samples; i++) channel[i] = view.getInt16(i * 2, true) / 0x8000;
    const node = this.ctx.createBufferSource();
    node.buffer = buffer;
    node.connect(this.outGain);
    const startAt = Math.max(this.ctx.currentTime + 0.02, this.nextAt);
    node.start(startAt);
    this.nextAt = startAt + buffer.duration;
    if (this.playing.size === 0) this.onSpeaking(true);
    this.playing.add(node);
    node.onended = () => {
      this.playing.delete(node);
      this.lastSoundAt = performance.now();
      if (this.playing.size === 0) this.onSpeaking(false);
    };
  }

  /** Stops Kynex mid-sentence: the patient spoke, or tapped an answer. */
  hush(): void {
    for (const node of this.playing) {
      node.onended = null;
      try {
        node.stop();
      } catch {
        /* already stopped */
      }
    }
    const was = this.playing.size > 0;
    if (was) this.lastSoundAt = performance.now();
    this.turnOpen = false;
    this.playing.clear();
    this.nextAt = 0;
    if (was) this.onSpeaking(false);
  }

  /** How loud the patient (mic) and Kynex (voice) are right now, 0 to 1, for the moving voice button. */
  levels(): { mic: number; voice: number } {
    if (this.analyser && this.analyserData && this.playing.size > 0) {
      this.analyser.getByteTimeDomainData(this.analyserData);
      let peak = 0;
      for (let i = 0; i < this.analyserData.length; i += 4) peak = Math.max(peak, Math.abs(this.analyserData[i]! - 128) / 128);
      this.voiceLevel = peak;
    } else {
      this.voiceLevel = 0;
    }
    return { mic: this.micLevel, voice: this.voiceLevel };
  }

  private stopMic(): void {
    this.mic?.getTracks().forEach((t) => t.stop());
    this.mic = null;
    this.micNode?.disconnect();
    this.micNode = null;
  }

  stop(): void {
    this.hush();
    this.stopMic();
    soundSession("auto");
    for (const n of this.nodes) n.disconnect();
    this.nodes = [];
    this.ctx = null; // the shared output stays, ready for the next time
  }
}
