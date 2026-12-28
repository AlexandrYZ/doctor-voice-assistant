import { chromium, webkit, devices } from 'playwright'
import assert from 'node:assert/strict'
const url = process.env.BASE_URL || 'http://localhost:4174/'
for (const engine of [chromium, webkit]) {
  const browser = await engine.launch()
  try {
    const page = await browser.newPage(
      engine === webkit
        ? devices['iPhone 13']
        : { viewport: { width: 1366, height: 920 }, permissions: ['clipboard-write', 'clipboard-read'] },
    )
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(6000)
    await page.goto(url)
    const button = (name) => page.getByRole('button', { name, exact: true })
    const field = (name) => page.getByLabel(name, { exact: true })
    await button('Как это работает').click()
    await button('Закрыть').click()
    await button('Далее').click()
    await page.getByText('Когда это началось?').waitFor()
    await button('Готовые примеры').click()
    assert.equal(await page.locator('.guide option').count(), 8)
    await page.locator('.guide select').selectOption('6')
    await button('Весь текст').click()
    assert.equal(await page.locator('dialog').count(), 0)
    assert.equal(await page.locator('.script .turn').count(), 7)
    const sideBySide = await page.evaluate(() => {
      const script = document.querySelector('.script').getBoundingClientRect()
      const field = document.querySelector('[aria-label="Жалобы"]').getBoundingClientRect()
      return (
        script.bottom > 0 &&
        script.top < innerHeight &&
        field.top >= 0 &&
        field.bottom <= innerHeight &&
        (script.right <= field.left || script.bottom <= field.top)
      )
    })
    assert.ok(sideBySide, 'Можно одновременно читать сценарий и видеть жалобы')
    await field('Жалобы').focus()
    assert.equal(await page.locator('.script').count(), 1)
    await page.getByText(/Назначаю рентгенографию/).waitFor()
    await button('По шагам').click()
    await button('Рассказ пациента').click()
    assert.equal(await page.locator('.reading strong').count(), 1)
    await button('Шаг 5').click()
    assert.equal(await page.locator('.reading strong').textContent(), 'Пациент')
    await button('Диалог с врачом').click()
    assert.equal(await page.locator('.reading strong').count(), 2)
    await button('Шаг 6').click()
    assert.match(await page.locator('.reading strong').textContent(), /Из карты/)
    await button('Шаг 7').click()
    assert.equal(await page.locator('.reading strong').textContent(), 'Врач')
    await page.locator('.guide select').selectOption('1')
    await page.getByText(/Меня беспокоит сильная/).waitFor()
    await button('Запустить демо').click()
    await page.waitForFunction(
      () => document.querySelector('[aria-label="Жалобы"]').value.includes('головная'),
      null,
      { timeout: 10000 },
    )
    await button('Весь текст').click()
    await field('Жалобы').fill('Боль в висках')
    await page.waitForSelector('.finished', { timeout: 35000 })
    assert.equal(await field('Жалобы').inputValue(), 'Боль в висках')
    assert.match(await page.locator('.words').textContent(), /Врач: .*\nПациент:/)
    assert.match(await field('Объективный статус').inputValue(), /Речь ясная/)
    assert.equal(await field('Артериальное давление').inputValue(), '140/90')
    assert.equal(await field('SpO₂').count(), 0)
    assert.equal(await page.locator('.group').nth(1).locator('b').textContent(), '2')
    assert.equal(await field('Аллергии').inputValue(), 'На аспирин после него была крапивница')
    if (engine === chromium) {
      await button('Скопировать протокол').click()
      const copy = await page.evaluate(() => navigator.clipboard.readText())
      assert.match(copy, /Боль в висках/)
      assert.match(copy, /ИМТ \(расчёт\): 25,5 кг\/м²/)
      assert.match(copy, /Осмотр и измерения\nАртериальное давление: 140\/90 мм рт. ст./)
      assert.doesNotMatch(copy, /SpO₂/)
    }
    await button('Изменить').click()
    await page
      .locator('dialog textarea')
      .fill('Болит горло.\nКакая температура?\nТридцать восемь.\nРост 170 вес 60.\nГлюкоза 5,6.')
    await button('Обновить протокол').click()
    assert.equal(await field('Жалобы').inputValue(), 'Боль в висках')
    assert.equal(await field('Температура').inputValue(), '38')
    assert.equal(await field('ИМТ').textContent(), '20,8')
    await field('Вес').fill('80')
    assert.equal(await field('ИМТ').textContent(), '27,7')
    await button('Добавить SpO₂').click()
    await field('SpO₂').fill('97')
    assert.equal(await field('SpO₂').inputValue(), '97')
    await page.locator('.group button[aria-expanded]').nth(3).click()
    assert.equal(await field('Глюкоза').inputValue(), '5.6')
    for (const width of [320, 375, 390, 768, 850, 1024, 1200, 1440]) {
      await page.setViewportSize({ width, height: 830 })
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'overflow ' + width,
      )
    }
    await button('Новый приём').click()
    await button('Отмена').click()
    assert.equal(await field('Вес').inputValue(), '80')
    await button('Новый приём').click()
    await button('Начать заново').click()
    assert.equal(await field('Жалобы').inputValue(), '')
    assert.equal(await field('ИМТ').textContent(), '—')
    assert.equal(await field('SpO₂').count(), 0)
    assert.equal(await page.locator('.words').textContent(), 'Здесь появится текст разговора')
    assert.deepEqual(errors, [])
    console.log(engine.name(), 'UI passed')
  } finally {
    await browser.close()
  }
}
