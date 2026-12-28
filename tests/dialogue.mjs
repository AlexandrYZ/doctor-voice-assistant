import { chromium, devices } from 'playwright'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const base = process.env.BASE_URL || 'http://localhost:4174/'
const dir = mkdtempSync(join(tmpdir(), 'visit-'))
// Simulate alternating turns using two rates and a lower register for the questions.
try {
  const dialogue = [
    'Что вас беспокоит?',
    'У меня болит голова.',
    'Какая у вас температура?',
    'Тридцать восемь.',
    'Какой у вас рост?',
    'Сто семьдесят.',
  ]
  const inputs = []
  for (const [i, text] of dialogue.entries()) {
    const audio = join(dir, i + '.aiff')
    execFileSync('say', [
      '-v',
      'Milena',
      '-r',
      i % 2 ? '145' : '166',
      '-o',
      audio,
      text + ' [[slnc 1200]]',
    ])
    inputs.push('-i', audio)
  }
  const wav = join(dir, 'turns.wav')
  const chains = dialogue
    .map(
      (_, i) =>
        '[' +
        i +
        ':a]aresample=48000,' +
        (i % 2 ? 'anull' : 'asetrate=42700,aresample=48000') +
        '[a' +
        i +
        ']',
    )
    .join(';')
  execFileSync('ffmpeg', [
    '-loglevel',
    'error',
    ...inputs,
    '-filter_complex',
    chains + ';[a0][a1][a2][a3][a4][a5]concat=n=6:v=0:a=1',
    wav,
  ])
  const browser = await chromium.launch({
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture=' + wav + '%noloop',
    ],
  })
  try {
    const page = await browser.newPage(devices['Pixel 7'])
    await page.goto(base)
    if (process.env.ASR === 'tinyasr') await page.locator('.engine select').selectOption('tinyasr')
    const click = (name) => page.getByRole('button', { name, exact: true }).click()
    await click('Начать запись')
    await page.waitForSelector('.recording')
    await page.waitForTimeout(18700)
    await click('Пауза')
    await page.waitForSelector('.paused')
    console.log('Paused', await page.locator('.words').textContent())
    assert.equal(await page.getByLabel('Температура', { exact: true }).inputValue(), '')
    await click('Продолжить')
    await page.waitForSelector('.recording')
    await click('Завершить')
    await page.waitForSelector('.finished')
    const result = await page
      .locator('.field input,.field textarea')
      .evaluateAll((nodes) =>
        Object.fromEntries(nodes.map((n) => [n.getAttribute('aria-label'), n.value])),
      )
    console.log(result)
    assert.match(result['Жалобы'], /голов/)
    assert.equal(result['Температура'], '38')
    assert.equal(result['Рост'], '170')
  } finally {
    await browser.close()
  }
} finally {
  rmSync(dir, { recursive: true, force: true })
}
