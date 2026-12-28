import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extract, withBMI, numbers } from '../src/extract.js'
import { cases, demoFor } from '../src/content.js'

test('числительные и десятичные дроби', () => {
  assert.equal(numbers('сто девяносто два шестьдесят одна два пять'), '192 61 2 5')
  assert.equal(numbers('тридцать семь и пять'), '37.5')
  assert.equal(numbers('тридцать семь целых две десятых'), '37.2')
})
test('поток показателей в одной фразе, единицы и ИМТ', () => {
  const line =
    'Мне тридцать пять лет рост сто семьдесят вес шестьдесят давление сто двадцать на восемьдесят пульс семьдесят два сатурация девяносто восемь частота дыхания восемнадцать гемоглобин сто тридцать пять глюкоза пять и две температура тридцать семь и пять'
  assert.deepEqual(withBMI(extract(line)), {
    age: '35',
    height: '170',
    weight: '60',
    bmi: '20.8',
    bp: '120/80',
    pulse: '72',
    oxygen: '98',
    rr: '18',
    hb: '135',
    glucose: '5.2',
    temp: '37.5',
  })
  assert.equal(withBMI({ height: '0', weight: '70' }).bmi, '')
  assert.deepEqual(extract('Глюкоза 5,4. Давление 115/75. Температура 36.7.'), {
    bp: '115/75',
    temp: '36.7',
    glucose: '5.4',
  })
})
test('ИМТ требует и роста в сантиметрах, и веса в килограммах', () => {
  for (const input of ['Вес 60.', 'Рост 170.', 'ИМТ 25. Вес 63.'])
    assert.equal(withBMI(extract(input, true)).bmi, '')
  assert.equal(withBMI({ height: '1,7', weight: '60' }).bmi, '')
  assert.equal(withBMI({ height: '170', weight: '60,5' }).bmi, '20.9')
})
test('показатели осмотра требуют названного измерения', () => {
  assert.equal(extract('Артериальное давление сто двадцать на восемьдесят.').bp, '120/80')
  assert.equal(extract('АД 120/80 мм рт. ст.').bp, '120/80')
  for (const input of [
    'Одышка и кашель.',
    'Кислород 10 литров в минуту.',
    'Сатурацию не измеряли.',
    'Какая сатурация?',
  ])
    assert.equal(extract(input, true).oxygen, undefined)
  for (const input of [
    'SpO₂ 98%',
    'Сатурация крови кислородом 98 процентов.',
    'Какая сатурация?\nДевяносто восемь.',
  ])
    assert.equal(extract(input, true).oxygen, '98')
})
test('связывает короткие ответы при завершении и учитывает поправку', () => {
  const speech =
    'Какая у вас температура?\nТридцать семь и пять\nТочнее тридцать восемь\nКакой у вас рост\nСто семьдесят пять\nКакой у вас вес\nШестьдесят три'
  assert.deepEqual(extract(speech), {})
  assert.deepEqual(extract(speech, true), { temp: '38', height: '175', weight: '63' })
  assert.equal(extract('Болей уже три дня', true).history, 'Длительность — 3 дня')
})
test('вопросы не создают жалобы, отрицания остаются в тексте', () => {
  assert.deepEqual(extract('Есть ли кашель?\nЕсть ли температура?\nПринимаете лекарства?', true), {})
  assert.deepEqual(extract('Кашель есть\nНет\nАллергии есть\nНет\nЛекарства не принимаю', true), {
    complaints: 'Кашель — нет',
    allergy: 'Нет',
    meds: 'Не принимаю',
  })
  assert.equal(extract('Кашля нет', true).complaints, 'Кашля нет')
  assert.equal(extract('Аллергия на лекарства', true).allergy, 'На лекарства')
  assert.equal(extract('Температуры нет', true).temp, undefined)
})
test('вопрос и ответ в одном фрагменте, без пунктуации', () => {
  assert.equal(
    extract('что вас беспокоит у меня сухой кашель и насморк').complaints,
    'Сухой кашель и насморк',
  )
})
test('перенос только продиктованных диагноза, осмотра и назначений', () => {
  const text =
    'При осмотре хрипы. Общее состояние хорошее. Основной диагноз J06.9. Сопутствующий диагноз гипертония. Назначаю анализ крови. Отделение терапия. Профиль помощи терапия. Врач Иванов.'
  assert.deepEqual(extract(text, true), {
    exam: 'Хрипы',
    condition: 'Хорошее',
    diagnosis: 'J06.9',
    secondary: 'Гипертония',
    plan: 'Анализ крови',
    department: 'Терапия',
    profile: 'Терапия',
    doctor: 'Иванов',
  })
})
const expectedCases = [
  [/кашель/, 'Нет', 'Вчера приняла парацетамол', 'Повторный осмотр если улучшения не будет'],
  [/головная боль/, 'На аспирин после него была крапивница', 'Амлодипин', 'Вести дневник головной боли'],
  [/поясница/, 'Нет', 'Метформин', 'Сохранять посильную активность'],
  [/чихание/, 'На пыльцу березы в прошлом году делали пробы', 'Цетиризин', 'Консультацию аллерголога'],
  [/головокружение/, 'На пенициллин в детстве была сыпь', 'Не принимаю', 'Анализ крови на ферритин'],
  [/жажда/, 'Нет', 'Метформин и лозартан', 'Анализ на гликированный гемоглобин'],
  [
    /голеностоп/,
    'На латекс от перчаток появляется сыпь',
    'Монтелукаст',
    'Рентгенографию правого голеностопного сустава чтобы исключить перелом',
  ],
  [/изжога/i, 'Нет', 'Левотироксин', 'Заканчивать ужин хотя бы за 3 часа до сна'],
]
for (const [i, { name }] of cases.entries()) {
  test(name + ' — рассказ и диалог', () => {
    const [symptom, allergy, meds, plan] = expectedCases[i]
    const parse = (dialogue) =>
      withBMI(
        extract(
          demoFor(i, dialogue)
            .map((t) => t.text)
            .join('\n'),
          true,
        ),
      )
    const solo = parse(false),
      full = parse(true)
    for (const k of [
      'age',
      'complaints',
      'history',
      'height',
      'weight',
      'bmi',
      'temp',
      'bp',
      'pulse',
      'chronic',
      'allergy',
      'meds',
    ]) {
      assert.ok(solo[k], k)
      assert.equal(full[k], solo[k], k)
    }
    assert.match(solo.complaints, symptom)
    assert.equal(solo.allergy, allergy)
    assert.equal(solo.meds, meds)
    for (const key of ['exam', 'diagnosis', 'plan']) assert.equal(solo[key], undefined)
    assert.ok(full.exam)
    assert.equal(full.plan, plan)
    if (i === 5) {
      assert.equal(full.diagnosis, 'Сахарный диабет второго типа')
      assert.equal(full.secondary, 'Гипертония')
      assert.equal(full.glucose, '7.4')
    } else assert.equal(full.diagnosis, undefined)
  })
}

test('реплики без меток ролей и пунктуации не добавляют в поля вопросы врача', () => {
  for (const [index, { name }] of cases.entries()) {
    const text = demoFor(index, true)
      .map((turn) => turn.text)
      .join('\n')
    const unmarked = text
      .replace(/(Врач|Пациент|Из карты): /g, '')
      .replace(/[.?!]/g, '\n')
      .replace(/,/g, '')
    assert.deepEqual(extract(unmarked, true), extract(text, true), name)
  }
})
