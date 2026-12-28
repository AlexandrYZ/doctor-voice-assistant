// A fresh worker per microphone session releases WASM memory on stop and cancel.
export function openTinyASR({ rate, signal, onText, finish }) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('tinyasr/worker.js', document.baseURI))
    let ready = false
    const timeout = setTimeout(() => fail('Истекло время загрузки TinyASR.'), 180000)
    function remove() {
      clearTimeout(timeout)
      signal.removeEventListener('abort', cancel)
      worker.terminate()
    }
    function cancel() {
      remove()
      reject(signal.reason)
    }
    function fail(detail) {
      remove()
      console.warn('TinyASR', detail)
      const message =
        'Не удалось запустить TinyASR. Проверьте сеть и поддержку WebAssembly или выберите Vosk.'
      if (ready) finish('Распознавание TinyASR прервалось. Проверьте последние слова.')
      else reject(new Error(message))
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onerror = (e) => fail(e.message)
    worker.onmessage = ({ data }) => {
      if (data.type === 'error') return fail(data.message)
      if (data.type === 'ready') {
        clearTimeout(timeout)
        ready = true
        resolve({
          push: (frame) => worker.postMessage(frame, [frame.buffer]),
          flush: () => worker.postMessage({ type: 'finish' }),
          remove,
        })
      }
      if (data.type === 'text') onText(data.text, data.final)
      if (data.type === 'done') {
        onText('', false)
        finish()
      }
    }
    worker.postMessage({ type: 'init', rate })
  })
}
