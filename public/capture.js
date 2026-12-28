// Batch mono input in 100 ms frames. The connected output remains silent.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.frame = new Float32Array(Math.round(sampleRate / 10))
    this.used = 0
    this.port.onmessage = () => {
      if (this.used) this.port.postMessage(this.frame.slice(0, this.used))
      this.port.postMessage(null)
      this.done = true
    }
  }
  process([input]) {
    if (this.done) return false
    if (input[0])
      for (const sample of input[0]) {
        this.frame[this.used++] = sample
        if (this.used === this.frame.length) {
          this.port.postMessage(this.frame)
          this.used = 0
        }
      }
    return true
  }
}
registerProcessor('capture', Capture)
