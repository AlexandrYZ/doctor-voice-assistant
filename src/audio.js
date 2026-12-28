import { openTinyASR } from './tinyasr'
import scriptUrl from 'vosk-browser/dist/vosk.js?url'

const url = new URL('vosk-model-small-ru-0.22.tar.gz', document.baseURI).href
let cached
function load() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    let model
    const timeout = setTimeout(fail, 180000)
    function fail() {
      clearTimeout(timeout)
      script.onload = null
      model?.terminate()
      cached = null
      reject(
        new Error(
          'Не удалось загрузить модель. Проверьте соединение и свободную память, затем повторите.',
        ),
      )
    }
    function init() {
      try {
        model = new window.Vosk.Model(url, -1)
        model.on('load', ({ result }) => {
          if (!result) return fail()
          clearTimeout(timeout)
          resolve(model)
        })
        model.addEventListener('error', fail, { once: true })
      } catch {
        fail()
      }
    }
    if (window.Vosk) return init()
    script.onload = init
    script.onerror = fail
    script.src = scriptUrl
    document.head.append(script)
  })
}

async function openVosk({ rate, signal, onText, finish }) {
  const model = await (cached ??= load())
  signal.throwIfAborted()
  const rec = new model.KaldiRecognizer(rate)
  // Vosk emits exactly one partial or final response per frame, plus the final flush.
  let pending = 0,
    flushed = false
  const receive =
    (final) =>
    ({ result }) => {
      pending--
      onText(final ? result.text : result.partial, final)
      if (flushed && !pending) finish()
    }
  rec.on('result', receive(true))
  rec.on('partialresult', receive(false))
  rec.on('error', () => finish('Ошибка распознавания. Попробуйте снова.'))

  return {
    push(data) {
      pending++
      rec.acceptWaveformFloat(data, rate)
    },
    flush() {
      flushed = true
      pending++
      rec.retrieveFinalResult()
    },
    remove() {
      rec.remove()
    },
  }
}

export async function capture({ onReady, onText, onLevel, onEnd, signal, mode }) {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode)
    throw new Error('Откройте страницу по HTTPS или на localhost в браузере с поддержкой микрофона.')
  const ctx = new AudioContext()
  let stream,
    rec,
    node,
    stopped = false
  const release = () => {
    stopped = true
    stream?.getTracks().forEach((t) => t.stop())
    node?.disconnect()
    if (ctx.state !== 'closed') ctx.close().catch(() => {})
    rec?.remove()
    rec = undefined
  }
  signal.addEventListener('abort', release, { once: true })
  try {
    let resolveStop,
      timer,
      flushed = false
    function finish(error) {
      if (stopped) return
      clearTimeout(timer)
      release()
      signal.removeEventListener('abort', release)
      if (error) onEnd(error)
      resolveStop?.()
    }
    const open = mode === 'tinyasr' ? openTinyASR : openVosk
    if (mode === 'tinyasr' && cached) {
      const previous = cached
      cached = null
      previous.then(
        (model) => model.terminate(),
        () => {},
      )
    }
    await Promise.all([ctx.resume(), ctx.audioWorklet.addModule('./capture.js')])
    signal.throwIfAborted()
    rec = await open({ rate: ctx.sampleRate, signal, onText, finish })
    signal.throwIfAborted()
    onReady()
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
    })
    signal.throwIfAborted()
    await ctx.resume()
    signal.throwIfAborted()
    const source = ctx.createMediaStreamSource(stream)
    node = new AudioWorkletNode(ctx, 'capture', { channelCount: 1, channelCountMode: 'explicit' })
    stream.getAudioTracks()[0].onended = () => finish('Микрофон отключён. Проверьте расшифровку.')
    node.port.onmessage = ({ data }) => {
      if (flushed || stopped) return
      if (!data) {
        flushed = true
        rec.flush()
        return
      }
      let total = 0
      for (const sample of data) total += sample * sample
      onLevel(Math.min(1, Math.sqrt(total / data.length) * 14))
      rec.push(data)
    }
    ctx.onstatechange = () => {
      if (!stopped && !resolveStop && ['interrupted', 'suspended'].includes(ctx.state)) {
        finish('Запись прервалась. Проверьте последние слова и нажмите «Продолжить».')
      }
    }
    source.connect(node).connect(ctx.destination)
    return () =>
      new Promise((resolve) => {
        if (stopped) return resolve()
        resolveStop = resolve
        timer = setTimeout(
          () => finish('Не удалось обработать конец записи. Проверьте последние слова.'),
          15000,
        )
        node.port.postMessage('flush')
        stream.getTracks().forEach((t) => t.stop())
      })
  } catch (error) {
    release()
    signal.removeEventListener('abort', release)
    if (error.name === 'NotAllowedError')
      throw new Error('Нет доступа к микрофону. Разрешите его в настройках сайта или попробуйте демо.')
    if (error.name === 'NotFoundError')
      throw new Error('Микрофон не найден. Подключите его или попробуйте демо.')
    throw error
  }
}
