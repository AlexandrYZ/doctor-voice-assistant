import { chromium } from 'playwright'
import assert from 'node:assert/strict'
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  await page.goto(process.env.BASE_URL || 'http://localhost:4174/')
  const engine = page.getByLabel('Способ распознавания')
  assert.equal(await engine.inputValue(), 'tinyasr')
  await engine.selectOption('vosk')
  const click = (name) => page.getByRole('button', { name, exact: true }).click()
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: () => Promise.reject(new DOMException('denied', 'NotAllowedError')) },
    })
  })
  await click('Начать запись')
  await click('Отменить')
  await page.waitForSelector('.idle')
  await click('Начать запись')
  await page.waitForSelector('.caption.error')
  assert.match(await page.locator('.caption').textContent(), /Нет доступа/)
  await engine.selectOption('tinyasr')
  await click('Начать запись')
  await click('Отменить')
  await page.waitForSelector('.idle')
  const path = '**/tinyasr/en-ru-uk.tzf.gz'
  await page.route(path, (route) => route.fulfill({ status: 404 }))
  await click('Начать запись')
  await page.waitForSelector('.caption.error')
  assert.match(await page.locator('.caption').textContent(), /TinyASR/)
  await page.unroute(path)
  await click('Начать запись')
  await page.waitForSelector('.caption.error')
  assert.match(await page.locator('.caption').textContent(), /Нет доступа/)
  await click('Ввести текст')
  await page.locator('dialog textarea').fill('У меня насморк и кашель.')
  await click('Обновить протокол')
  assert.equal(await page.getByLabel('Жалобы').inputValue(), 'Насморк и кашель')
  assert.equal(await page.locator('.caption.error').count(), 0)
  console.log('Cancellation, permission denial and recovery passed')
} finally {
  await browser.close()
}
