/*
 * "Talk to Kynex" microphone tap. Runs on the audio thread: collects the microphone
 * signal into small blocks and hands them to the page, which sends them to the voice service.
 * Kept as a plain file because the app's security policy only runs scripts served by Kynex itself.
 */
class MicCapture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(2048);
    this.filled = 0;
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    let offset = 0;
    while (offset < channel.length) {
      const take = Math.min(channel.length - offset, this.block.length - this.filled);
      this.block.set(channel.subarray(offset, offset + take), this.filled);
      this.filled += take;
      offset += take;
      if (this.filled === this.block.length) {
        this.port.postMessage(this.block.slice(0));
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor("kynex-mic-capture", MicCapture);
