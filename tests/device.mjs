import { chromium, webkit, devices } from 'playwright'
import assert from 'node:assert/strict'
const url = process.env.BASE_URL || 'http://localhost:4174/'
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage(devices[engine === webkit ? 'iPhone 13' : 'Pixel 7'])
    page.setDefaultTimeout(5000)
    const errors = [],
      requests = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => requests.push(r.url()))
    await page.goto(url)
    const mode = page.getByLabel('Способ распознавания')
    const button = (name) => page.getByRole('button', { name, exact: true })
    const field = (name) => page.getByLabel(name, { exact: true })
    // Never start a remote-capable API when it does not expose a local-only switch.
    await page.evaluate(() => {
      class Remote {
        start() {
          window.remoteUsed = true
        }
      }
      for (const key of ['SpeechRecognition', 'webkitSpeechRecognition'])
        Object.defineProperty(window, key, { value: Remote, configurable: true })
    })
    await mode.selectOption('device')
    await page.getByText(/не подтвердил поддержку/).waitFor()
    await button('Диктовать с клавиатуры').click()
    const textarea = field('Диктовка с клавиатуры')
    await textarea.fill('Вес 60.')
    assert.equal(await field('ИМТ').textContent(), '—')
    await textarea.fill('Вес 60. Рост 170. Сатурация 98.')
    assert.equal(await field('ИМТ').textContent(), '20,8')
    assert.equal(await field('SpO₂').inputValue(), '98')
    await textarea.fill('У меня кашель. Давление 125 на 80. Температура 37,6.')
    assert.equal(await field('SpO₂').count(), 0)
    assert.equal(await field('Артериальное давление').inputValue(), '125/80')
    assert.equal(await field('Температура').inputValue(), '37.6')
    await textarea.fill('У меня кашель. Какая температура? Тридцать семь и пять.')
    await button('Завершить диктовку').click()
    assert.equal(await field('Температура').inputValue(), '37.5')
    assert.equal(await page.evaluate(() => !!window.remoteUsed), false)
    await mode.selectOption('vosk')
    assert.match(await page.locator('.words').textContent(), /кашель/)
    await button('Новый приём').click()
    await button('Начать заново').click()
    // A deterministic test double implements cumulative Web Speech results.
    await page.evaluate(() => {
      window.configs = []
      class Local {
        get processLocally() {
          return this.local
        }
        set processLocally(value) {
          this.local = value
        }
        get quality() {
          return this.level
        }
        set quality(value) {
          this.level = value
        }
        static async available(config) {
          window.configs.push(config)
          if (config.quality !== 'dictation') return 'unavailable'
          return window.installed ? 'available' : 'downloadable'
        }
        static async install(config) {
          window.configs.push(config)
          window.installed = true
          return true
        }
        start() {
          window.rec = this
          this.onstart()
        }
        send(final, interim = '') {
          const results = final.map((transcript) =>
            Object.assign([{ transcript }], { isFinal: true }),
          )
          if (interim) results.push(Object.assign([{ transcript: interim }], { isFinal: false }))
          this.onresult({ results })
        }
        stop() {
          this.send(this.next)
          this.onend()
        }
        abort() {
          window.aborted = true
        }
      }
      Object.defineProperty(window, 'SpeechRecognition', { value: Local, configurable: true })
    })
    await mode.selectOption('device')
    await button('Установить русский язык').click()
    await button('Начать запись').click()
    await page.locator('.recording').waitFor()
    const data = await page.evaluate(() => {
      const { local, lang, level, continuous, interimResults } = window.rec
      window.rec.send([], 'Рост 160')
      return { local, lang, level, continuous, interimResults }
    })
    assert.deepEqual(data, {
      local: true,
      lang: 'ru-RU',
      level: 'dictation',
      continuous: true,
      interimResults: true,
    })
    await page.waitForFunction(() => document.querySelector('[aria-label="Рост"]').value === '160')
    assert.equal(await field('Рост').inputValue(), '160')
    await page.evaluate(() => {
      window.rec.send(['Рост 170'], 'Вес 65')
      window.rec.send(['Рост 170'], 'Вес 60')
      window.rec.next = ['Рост 170', 'Вес 60']
    })
    await page.waitForFunction(() => document.querySelector('[aria-label="ИМТ"]').value === '20,8')
    assert.equal(await field('ИМТ').textContent(), '20,8')
    await button('Пауза').click()
    assert.equal(await page.locator('.words').textContent(), 'Рост 170\nВес 60')
    await button('Продолжить').click()
    await page.waitForSelector('.recording')
    await page.evaluate(() => (window.rec.next = ['Пульс 75']))
    await button('Завершить').click()
    await page.waitForFunction(() => document.querySelector('[aria-label="Пульс"]').value === '75')
    assert.equal(await field('Пульс').inputValue(), '75')
    assert.equal(
      await page.evaluate(() =>
        window.configs.every((o) => o.processLocally && o.langs[0] === 'ru-RU'),
      ),
      true,
    )
    await button('Дополнить запись').click()
    await page.waitForSelector('.recording')
    await page.evaluate(() => window.rec.onerror({ error: 'no-speech' }))
    await page.waitForSelector('.paused')
    await mode.selectOption('vosk')
    await page.waitForFunction(() => document.querySelector('[aria-label="Пульс"]').value === '75')
    assert.equal(await field('Пульс').inputValue(), '75')
    await mode.selectOption('device')
    await button('Продолжить').click()
    await page.waitForSelector('.recording')
    const spoken = 'Полис ОМС из НИЛС. С операция 98%. Принимаю медформен.'
    await page.evaluate((text) => (window.rec.next = [text]), spoken)
    await button('Завершить').click()
    await page.waitForSelector('.finished')
    assert.match(
      await page.locator('.words').textContent(),
      /Полис ОМС и СНИЛС. Сатурация 98%. Принимаю медформен./,
    )
    assert.equal(await field('SpO₂').inputValue(), '98')
    await page.getByText('Текст до коррекции').click()
    assert.ok((await page.locator('details').innerText()).includes(spoken))
    await button('Проверить названия препаратов').click()
    await button('медформен → метформин').click()
    await button('Обновить протокол').click()
    assert.match(await page.locator('.words').textContent(), /Принимаю метформин/)
    assert.equal(await field('Принимаемые препараты').inputValue(), 'Метформин')
    await button('Изменить').click()
    await page.locator('dialog textarea').fill(spoken)
    await button('Обновить протокол').click()
    assert.equal(await page.locator('.words').textContent(), spoken)
    assert.equal(await page.locator('.transcript details').count(), 0)
    assert.deepEqual(
      requests.filter(
        (src) => src.includes('vosk') || src.includes('.tar.gz') || src.includes('/tinyasr/'),
      ),
      [],
    )
    assert.deepEqual(errors, [])
    console.log(
      engine.name(),
      'local-only guard, keyboard, install, interim, pause/resume, final, interruption passed',
    )
  } finally {
    await browser.close()
  }
}
