import { chromium, webkit, devices } from 'playwright'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const wav = resolve(process.argv[2] || '/tmp/doctor.wav')
const url = process.env.BASE_URL || 'http://localhost:4174/'
for (const engine of process.env.WEBKIT ? [webkit] : [chromium, webkit]) {
  const isChrome = engine === chromium
  const browser = await engine.launch(
    isChrome
      ? {
          args: [
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
            '--use-file-for-fake-audio-capture=' + wav + '%noloop',
          ],
        }
      : {},
  )
  try {
    const page = await browser.newPage(devices[isChrome ? 'Pixel 7' : 'iPhone 13'])
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 200))
    })
    page.on('pageerror', (e) => console.error(e))
    const requests = []
    page.on('request', (r) => requests.push([r.method(), r.url()]))
    await page.goto(url)
    if (!isChrome)
      await page.evaluate((data) => {
        const media = async () => {
          const ctx = new AudioContext()
          const out = ctx.createMediaStreamDestination()
          const source = ctx.createBufferSource()
          source.buffer = await ctx.decodeAudioData(
            Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer,
          )
          source.connect(out)
          await ctx.resume()
          source.start(ctx.currentTime + 0.25)
          return out.stream
        }
        Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: media } })
      }, readFileSync(wav).toString('base64'))
    const tiny = process.env.ASR === 'tinyasr'
    if (tiny) await page.locator('.engine select').selectOption('tinyasr')
    const start = Date.now()
    await page.getByText('Начать запись').click()
    await page.waitForSelector('.recording,.error', { timeout: 30000 })
    console.log(
      engine.name(),
      Date.now() - start,
      'ms to recording',
      await page.locator('.caption').textContent(),
    )
    assert.equal(await page.locator('.error').count(), 0)
    await page.getByRole('button', { name: 'Готовые примеры' }).click()
    await page.getByRole('button', { name: 'Весь текст' }).click()
    assert.equal(await page.locator('dialog').count(), 0)
    const script = page.locator('.script')
    const before = await script.evaluate((el) => {
      el.scrollTop = 120
      return el.scrollTop
    })
    assert.ok(before > 0)
    await page.waitForTimeout(7500)
    console.log('live', await page.locator('.words').textContent())
    const live = await page.getByLabel('Жалобы', { exact: true }).inputValue()
    const form = page.locator('#protocol')
    await form.evaluate((el) => {
      el.scrollTop = 200
    })
    assert.ok(await form.evaluate((el) => el.scrollTop > 0))
    assert.equal(await script.evaluate((el) => el.scrollTop), before)
    await page.waitForTimeout(11700)
    assert.equal(await script.evaluate((el) => el.scrollTop), before)
    await page.getByText('Завершить', { exact: true }).first().click()
    await page.waitForSelector('.finished')
    console.log('transcript', await page.locator('.words').textContent())
    const values = await page
      .locator('.field input,.field textarea, .calculation output')
      .evaluateAll((nodes) =>
        Object.fromEntries(nodes.map((n) => [n.ariaLabel || n.getAttribute('aria-label'), n.value])),
      )
    console.log(values, await page.locator('.caption').textContent())
    assert.match(live, /кашель/i)
    assert.match(values['Жалобы'], /кашель/i)
    assert.equal(values['Рост'], '170')
    assert.equal(values['Вес'], '60')
    assert.equal(values['ИМТ'], '20,8')
    assert.equal(values['Температура'], '38')
    assert.equal(values['Артериальное давление'], '120/80')
    assert.equal(values['Аллергии'], 'Нет')
    assert.match(values['Анамнез заболевания'], /3 дня/)
    assert.ok(requests.some(([, url]) => url.endsWith(tiny ? 'en-ru-uk.tzf.gz' : 'tar.gz')))
    assert.ok(!requests.some(([, src]) => (tiny ? src.includes('vosk') : src.includes('/tinyasr/'))))
    assert.ok(
      requests.every(
        ([verb, src]) =>
          verb === 'GET' && (src.startsWith(url) || src.startsWith('blob:') || src.startsWith('data:')),
      ),
    )
  } finally {
    await browser.close()
  }
}
