// Compare final transcripts from both browser engines using the same synthetic WAVs.
import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const base = process.env.BASE_URL || 'http://localhost:4174/'
const dir = 'test-results/terms'
mkdirSync(dir, { recursive: true })

// Use spoken letter names so the synthesizer does not guess how to read initials.
const cases = [
  ['О эм эс.', 'ОМС'],
  ['Снилс.', 'СНИЛС'],
  ['У вас есть полис о эм эс?', 'ОМС'],
  ['Назовите номер снилс.', 'СНИЛС'],
  ['Предъявите полис о эм эс и снилс.', 'ОМС', 'СНИЛС'],
  ['У меня полис дэ эм эс.', 'ДМС'],
  ['Откройте карту в мис.', 'МИС'],
  ['Проверьте запись в емиас.', 'ЕМИАС'],
  ['Врач назначил э ка гэ.', 'ЭКГ'],
  ['Сделайте узи брюшной полости.', 'УЗИ'],
  ['Назначили эм эр тэ головного мозга.', 'МРТ'],
  ['Пациент прошёл ка тэ лёгких.', 'КТ'],
  ['Возьмите мазок на пэ цэ эр.', 'ПЦР'],
  ['В карте указан диагноз о эр вэ и.', 'ОРВИ'],
  ['Проверьте уровень гемоглобина и глюкозы.', 'гемоглобина', 'глюкозы'],
  ['Сатурация девяносто восемь процентов.', 'сатурация'],
  ['У пациента артериальная гипертензия.', 'артериальная гипертензия'],
  ['У меня сахарный диабет второго типа.', 'сахарный диабет'],
  ['Диагноз хронический бронхит.', 'хронический бронхит'],
  ['Принимаю метформин и амлодипин.', 'метформин', 'амлодипин'],
  ['Врач назначил амоксициллин.', 'амоксициллин'],
  ['Принимал парацетамол и ибупрофен.', 'парацетамол', 'ибупрофен'],
]

// Longer recordings are for manual review only. A term can occur more than once.
const visits = [
  [
    'Добрый день. Для оформления карты мне нужны ваш паспорт, полис о эм эс и снилс. [[slnc 800]] Вот мой полис о эм эс. А снилс я забыл дома. [[slnc 800]] Ничего страшного. Назовите номер снилс.',
  ],
  [
    'У меня сахарный диабет второго типа. [[slnc 700]] Принимаю метформин. [[slnc 700]] Вчера мне сделали э ка гэ и узи брюшной полости. [[slnc 700]] Результаты уже есть в емиас.',
  ],
]

function matches(text, term) {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []
  return (' ' + words.join(' ') + ' ').includes(' ' + term.toLowerCase() + ' ')
}

async function transcribe(page, wav) {
  await page.evaluate(async (data) => {
    const ctx = new AudioContext({ sampleRate: 48000 })
    const source = ctx.createBufferSource()
    source.buffer = await ctx.decodeAudioData(
      Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer,
    )
    const out = ctx.createMediaStreamDestination()
    source.connect(out)
    window.played = new Promise((resolve) => {
      source.onended = () => resolve(true)
    })
    navigator.mediaDevices.getUserMedia = async () => {
      await ctx.resume()
      source.start(ctx.currentTime + 0.3)
      return out.stream
    }
    window.closeInput = () => ctx.close()
  }, wav)
  const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
  await click('Начать запись')
  await page.waitForSelector('.recording')
  await page.waitForFunction(() => window.played)
  await page.waitForTimeout(450)
  await click('Завершить')
  await page.waitForSelector('.finished')
  await page.evaluate(() => window.closeInput())
  if (await page.locator('.error').count()) throw Error(await page.locator('.error').innerText())
  const text = await page
    .locator('.words')
    .evaluate((el) => (el.classList.contains('empty') ? '' : el.textContent))
  const raw = await page
    .locator('.transcript')
    .evaluate((el) => el.querySelector('.original')?.textContent)
  await click('Новый приём')
  await click('Начать заново')
  return { raw: raw ?? text, text }
}

const browser = await chromium.launch()
try {
  console.log('Chromium', browser.version())
  const pages = await Promise.all(
    ['vosk', 'tinyasr'].map(async (mode) => {
      const page = await browser.newPage()
      await page.goto(base)
      await page.locator('.engine select').selectOption(mode)
      return page
    }),
  )
  const results = []
  for (const [rate, samples] of [
    [145, cases],
    [185, cases],
    [155, visits],
  ]) {
    for (const [i, [spoken, ...terms]] of samples.entries()) {
      const file = dir + '/' + rate + '-' + (i + 1) + '.wav'
      execFileSync('say', [
        '-v',
        'Milena',
        '-r',
        String(rate),
        '--file-format=WAVE',
        '--data-format=LEI16@48000',
        '-o',
        file,
        spoken,
      ])
      const wav = readFileSync(file).toString('base64')
      const [vosk, tinyasr] = await Promise.all(pages.map((page) => transcribe(page, wav)))
      const row = {
        rate,
        spoken,
        terms,
        vosk: vosk.raw,
        tinyasr: tinyasr.raw,
        voskCorrected: vosk.text,
        tinyasrCorrected: tinyasr.text,
      }
      console.log(rate, terms.join(', ') || 'Диалог', '|', vosk.text, '|', tinyasr.text)
      results.push(row)
      writeFileSync(dir + '/results.json', JSON.stringify(results, null, 2))
    }
  }
  for (const mode of ['vosk', 'voskCorrected', 'tinyasr', 'tinyasrCorrected']) {
    const hits = results.flatMap((row) => row.terms.map((term) => matches(row[mode], term)))
    console.log(mode, hits.filter(Boolean).length, '/', hits.length)
  }
} finally {
  await browser.close()
}
