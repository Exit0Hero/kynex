/**
 * Sound in and out for "Talk to Kynex".
 *
 * In: the microphone, with the browser's own echo removal and light noise reduction
 * (strong noise removal before speech recognition tends to make it hear worse), turned
 * into the format the voice service wants (16 kHz, 16-bit).
 * Out: the voice service's speech (24 kHz, 16-bit) played without gaps, and stopped at
 * once when the patient starts talking over it.
 */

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

export class TalkAudio {
  private ctx: AudioContext | null = null;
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
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    await this.ctx.resume();
    this.outGain = this.ctx.createGain();
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);
    this.outGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
  }

  /** Turns the microphone on. Returns false (and the reason) if the patient or the device says no. */
  async startMic(): Promise<{ ok: true } | { ok: false; reason: string }> {
    if (!this.ctx) return { ok: false, reason: "Sound isn't ready." };
    if (!navigator.mediaDevices?.getUserMedia) return { ok: false, reason: "This browser can't use the microphone here." };
    try {
      this.mic = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      return { ok: false, reason: name === "NotAllowedError" ? "Microphone access was not allowed." : "No microphone was found." };
    }
    try {
      await this.ctx.audioWorklet.addModule("/talk-audio/mic-worklet.js");
    } catch {
      this.stopMic();
      return { ok: false, reason: "The microphone couldn't be started in this browser." };
    }
    const source = this.ctx.createMediaStreamSource(this.mic);
    this.micNode = new AudioWorkletNode(this.ctx, "kynex-mic-capture");
    const rate = this.ctx.sampleRate;
    this.micNode.port.onmessage = (e: MessageEvent<Float32Array>) => {
      const block = e.data;
      let peak = 0;
      for (let i = 0; i < block.length; i += 8) peak = Math.max(peak, Math.abs(block[i]!));
      this.micLevel = this.muted ? 0 : peak;
      if (!this.muted) this.onMicAudio(toBase64(to16k(block, rate)));
    };
    // The worklet has to be connected to run, but must stay silent (no echo of the patient's own voice).
    const silent = this.ctx.createGain();
    silent.gain.value = 0;
    source.connect(this.micNode);
    this.micNode.connect(silent);
    silent.connect(this.ctx.destination);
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
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
