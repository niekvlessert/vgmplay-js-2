/**
 * AudioWorklet processor for VGMPlay-js
 * Receives pre-generated audio buffers from the main thread via postMessage
 * and outputs them in the process() callback.
 */
class VGMPlayProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    // Ring buffer: array of {left: Float32Array, right: Float32Array}
    this.queue = [];
    this.currentChunk = null;
    this.currentOffset = 0;
    this.playing = false;
    this.epoch = 0;
    this.framesPlayed = 0;
    this.lastReport = 0;
    this.underrun = false;

    this.port.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === 'buffer') {
        this.queue.push({ left: msg.left, right: msg.right });
      } else if (msg.type === 'start') {
        this.playing = true;
      } else if (msg.type === 'pause') {
        this.playing = false;
      } else if (msg.type === 'stop') {
        this.playing = false;
        this.queue = [];
        this.currentChunk = null;
        this.currentOffset = 0;
        this.epoch = msg.epoch || 0;
        this.framesPlayed = 0;
        this.lastReport = 0;
        this.underrun = false;
      }
    };
  }

  process(inputs, outputs, parameters) {
    const output = outputs[0];
    if (!output || output.length < 2) return true;

    const outLeft = output[0];
    const outRight = output[1];
    const frameCount = outLeft.length; // typically 128

    if (!this.playing) {
      // Output silence
      outLeft.fill(0);
      outRight.fill(0);
      return true;
    }

    let written = 0;

    while (written < frameCount) {
      // Get a chunk if we don't have one
      if (!this.currentChunk) {
        if (this.queue.length === 0) {
          // Underrun — fill remainder with silence
          outLeft.fill(0, written);
          outRight.fill(0, written);
          break;
        }
        this.currentChunk = this.queue.shift();
        this.currentOffset = 0;
      }

      const chunkLeft = this.currentChunk.left;
      const chunkRight = this.currentChunk.right;
      const available = chunkLeft.length - this.currentOffset;
      const needed = frameCount - written;
      const toCopy = Math.min(available, needed);

      for (let i = 0; i < toCopy; i++) {
        outLeft[written + i] = chunkLeft[this.currentOffset + i];
        outRight[written + i] = chunkRight[this.currentOffset + i];
      }

      written += toCopy;
      this.currentOffset += toCopy;

      if (this.currentOffset >= chunkLeft.length) {
        this.currentChunk = null;
        this.currentOffset = 0;
      }
    }

    this.framesPlayed += written;
    const underrun = written < frameCount;
    const needsData = this.queue.length < 6;
    if (needsData || underrun !== this.underrun || this.framesPlayed - this.lastReport >= 2048) {
      this.port.postMessage({
        type: needsData ? 'need-data' : 'progress',
        epoch: this.epoch,
        framesPlayed: this.framesPlayed,
        underrun
      });
      this.lastReport = this.framesPlayed;
    }
    this.underrun = underrun;

    return true;
  }
}

registerProcessor('vgmplay-processor', VGMPlayProcessor);
