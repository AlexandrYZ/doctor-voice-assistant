// Single-threaded TinyASR ABI, Russian session. No SharedArrayBuffer or external requests.
let api, session, rate
const utf8 = new TextDecoder()

async function bytes(file) {
  const response = await fetch(file)
  if (!response.ok) throw new Error(file + ' HTTP ' + response.status)
  const data = new Uint8Array(await response.arrayBuffer())
  // A static host may already have decoded the .gz response.
  if (data[0] !== 31 || data[1] !== 139) return data
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

function readString(ptr) {
  if (!ptr) return ''
  const memory = new Uint8Array(api.memory.buffer)
  const end = memory.indexOf(0, ptr)
  if (end < 0) throw new Error('Invalid TinyASR response')
  return utf8.decode(memory.subarray(ptr, end))
}

// Reacquire memory after every allocation because WASM memory can grow.
function withBytes(data, use) {
  const length = data.byteLength
  const ptr = api.tinyasr_alloc(length)
  if (!ptr) throw new Error('TinyASR allocation failed')
  try {
    new Uint8Array(api.memory.buffer, ptr, length).set(
      new Uint8Array(data.buffer, data.byteOffset, length),
    )
    return use(ptr, length)
  } finally {
    api.tinyasr_dealloc(ptr, length)
  }
}

function checked(create) {
  return withBytes(new Uint8Array(512), (err, n) => {
    const handle = create(err, n)
    if (!handle) throw new Error(readString(err) || 'TinyASR initialization failed')
    return handle
  })
}

async function init() {
  const [wasm, vad, model] = await Promise.all(
    ['tinyasr.wasm', 'silero_vad.onnx.gz', 'en-ru-uk.tzf.gz'].map(bytes),
  )
  const { instance } = await WebAssembly.instantiate(wasm, {
    env: { now: () => performance.now() / 1000 },
  })
  api = instance.exports
  const models = withBytes(model, (weights, size) =>
    withBytes(vad, (activity, length) =>
      checked((err, n) => api.tinyasr_load(weights, size, activity, length, err, n)),
    ),
  )
  session = withBytes(new TextEncoder().encode('ru\0'), (lang) =>
    checked((err, n) => api.tinyasr_session_new(models, lang, api.tinyasr_clock(), 4, 0, err, n)),
  )
}

// Integrate each input sample over the corresponding 16 kHz time interval.
// Retain fractional intervals across chunks (including 44.1 kHz microphones).
let filled = 0,
  sum = 0
function pcm16k(input, final = false) {
  if (rate === 16000) return input
  const output = new Float32Array(Math.ceil((input.length * 16000 + filled) / rate))
  let index = 0
  for (const sample of input) {
    let remaining = 16000
    while (remaining > 0) {
      const weight = Math.min(remaining, rate - filled)
      sum += weight * sample
      remaining -= weight
      filled += weight
      if (filled === rate) {
        output[index++] = sum / rate
        filled = 0
        sum = 0
      }
    }
  }
  if (final && filled) output[index++] = sum / filled
  return output.subarray(0, index)
}

function events(ptr) {
  const updates = JSON.parse(readString(ptr))
  for (const event of updates) {
    // No tinypar paragraph model is loaded, so only commit appends to the transcript.
    const final = event.type === 'commit'
    if (!final && event.type !== 'partial') continue
    const words = final ? event.words : [...event.open, ...event.tail]
    const text = words
      .map((w) => (w.join ? '' : ' ') + w.text)
      .join('')
      .trim()
    postMessage({ type: 'text', text, final })
  }
}
function push(data) {
  if (data.length) withBytes(data, (ptr) => events(api.tinyasr_session_push(session, ptr, data.length)))
}

self.onmessage = async ({ data }) => {
  try {
    if (data.type === 'init') {
      rate = data.rate
      await init()
      postMessage({ type: 'ready' })
    } else if (data.type === 'finish') {
      push(pcm16k(new Float32Array(), true))
      events(api.tinyasr_session_finish(session))
      api.tinyasr_session_free(session)
      postMessage({ type: 'done' })
    } else {
      push(pcm16k(data))
    }
  } catch (e) {
    postMessage({ type: 'error', message: e.message })
  }
}
