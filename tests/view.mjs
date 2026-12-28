import { chromium } from 'playwright'
const b = await chromium.launch()
const p = await b.newPage()
p.on('pageerror', console.error)
await p.goto(process.env.BASE_URL || 'http://localhost:4174/')
await p.waitForSelector('h1', { timeout: 4000 })
await p.evaluate(() => document.fonts.ready)
for (const width of [1440, 390, 910, 320]) {
  await p.setViewportSize({ width, height: 940 })
  await p.screenshot({ path: '/tmp/doc' + width + '.png', fullPage: true })
}
await b.close()
