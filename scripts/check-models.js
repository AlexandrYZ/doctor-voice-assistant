import { hash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const models = {
  'public/vosk-model-small-ru-0.22.tar.gz':
    '8fe7cdad6ff8ed471a8c671a608f21f12cf871601882a64625034fd3ed2bc06e',
  'public/tinyasr/en-ru-uk.tzf.gz':
    '5215d4e6c90b9c119f1267862d83833ba5b6ea9c28c5df4ebefe4265e26f2f53',
  'public/tinyasr/silero_vad.onnx.gz':
    '4f4fd094f7d05a852d037c5c190c91fd2c0b87047f4f788da63ad7322e7fbc13',
  'public/tinyasr/tinyasr.wasm':
    'feaf674f85b66ff80243397f3c10f103d5eef92ffae277490601ea45af2eb0e7',
}

for (const [path, expected] of Object.entries(models)) {
  if (hash('sha256', readFileSync(path)) !== expected) {
    throw new Error(`Не совпадает SHA-256 файла ${path}. Проверьте его версию в Git.`)
  }
}
