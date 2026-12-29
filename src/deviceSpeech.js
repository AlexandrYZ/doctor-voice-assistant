// Presence of webkitSpeechRecognition alone does not imply offline support.
export function localRecognizer() {
  return [window.SpeechRecognition, window.webkitSpeechRecognition].find(
    (api) => api?.prototype && 'processLocally' in api.prototype,
  )
}

function options(quality) {
  return { langs: ['ru-RU'], processLocally: true, ...(quality ? { quality } : {}) }
}

export async function checkRussian(api) {
  if (!api) return { state: 'unavailable' }
  // A browser can enforce local execution even if it lacks the pack manager.
  if (!api.available) return { state: 'ready' }
  let pending
  const levels = 'quality' in api.prototype ? ['conversation', 'dictation', undefined] : [undefined]
  for (const quality of levels) {
    try {
      const state = await api.available(options(quality))
      if (state === 'available') return { state: 'ready', quality }
      if (!pending && state === 'downloadable' && api.install)
        pending = { state: 'downloadable', quality }
      if (state === 'downloading') pending = { state: 'downloading', quality }
    } catch {
      /* Try an older version of the API without a quality option. */
    }
  }
  return pending || { state: 'unavailable' }
}

export function installRussian(api, quality) {
  return api.install(options(quality))
}

const errors = {
  'not-allowed': 'Нет доступа к микрофону или распознаванию речи. Проверьте разрешения сайта.',
  'audio-capture': 'Проверьте, свободен ли микрофон.',
  'no-speech': 'Речь не обнаружена. Попробуйте ещё раз.',
  'language-not-supported': 'Нет локальной поддержки русского языка. Выберите TinyASR.',
  'service-not-allowed': 'Браузер запретил встроенное распознавание. Выберите TinyASR.',
  network: 'Системное распознавание недоступно. Попробуйте TinyASR.',
}

export function captureDevice({ signal, onReady, onText, onLevel, onEnd, quality }) {
  return new Promise((resolve, reject) => {
    const Api = localRecognizer()
    if (!Api) throw new Error('Локальное распознавание недоступно. Выберите TinyASR.')
    const engine = new Api()
    engine.lang = 'ru-RU'
    engine.continuous = true
    engine.interimResults = true
    if (quality) engine.quality = quality
    engine.processLocally = true
    if (engine.processLocally !== true) throw new Error('Не удалось включить локальное распознавание.')

    let committed = 0,
      started = false,
      closed = false,
      stopping,
      timeout
    function cleanup() {
      closed = true
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      engine.onstart = engine.onresult = engine.onend = engine.onerror = null
      engine.onspeechstart = engine.onspeechend = null
      onLevel(0)
    }
    function cancel() {
      cleanup()
      try {
        engine.abort()
      } catch {}
      if (!started) reject(signal.reason)
      stopping?.()
    }
    function finish(message) {
      if (closed) return
      cleanup()
      if (!started) reject(new Error(message || 'Не удалось запустить системное распознавание.'))
      else if (!stopping || message)
        onEnd(message || 'Устройство остановило распознавание. Нажмите «Продолжить».')
      stopping?.()
    }
    function stop() {
      if (closed) return Promise.resolve()
      return new Promise((done) => {
        stopping = done
        // stop() can deliver one more final result before end.
        timeout = setTimeout(() => {
          finish('Устройство не подтвердило последние слова. Проверьте текст.')
          try {
            engine.abort()
          } catch {}
        }, 6000)
        try {
          engine.stop()
        } catch {
          finish('Проверьте последние слова в расшифровке.')
        }
      })
    }
    engine.onstart = () => {
      started = true
      resolve(stop)
    }
    engine.onspeechstart = () => onLevel(0.65)
    engine.onspeechend = () => onLevel(0)
    engine.onresult = ({ results }) => {
      // The array contains the entire current session, including previously committed phrases.
      const provisional = []
      for (let i = committed; i < results.length; i++) {
        const phrase = results[i][0].transcript.trim()
        if (results[i].isFinal) {
          committed = i + 1
          onText(phrase, true)
        } else provisional.push(phrase)
      }
      onText(provisional.join(' '), false)
    }
    engine.onerror = (e) =>
      finish(errors[e.error] || 'Встроенное распознавание прервано. Можно продолжить с TinyASR.')
    engine.onend = () => finish()
    signal.throwIfAborted()
    signal.addEventListener('abort', cancel, { once: true })
    onReady()
    try {
      engine.start()
    } catch {
      finish('Не удалось запустить системное распознавание. Выберите TinyASR.')
    }
  })
}
