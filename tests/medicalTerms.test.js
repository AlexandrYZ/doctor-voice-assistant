import { test } from 'node:test'
import assert from 'node:assert/strict'
import { correctMedicalTerms as correct, medicationSuggestions } from '../src/medicalTerms.js'

test('сокращения в регистратуре и ошибки обеих моделей', () => {
  assert.equal(correct('Предъявите полез ОМС и СНИЛС.'), 'Предъявите полис ОМС и СНИЛС.')
  assert.equal(correct('Предъявите полис ОМС из НИЛС.'), 'Предъявите полис ОМС и СНИЛС.')
  assert.equal(correct('предъявите поле своей моя с и снилось'), 'предъявите полис ОМС и СНИЛС')
  assert.equal(correct('Назовите номер снилось.'), 'Назовите номер СНИЛС.')
  assert.equal(correct('Полис о эм эс, снилс и дмс'), 'Полис ОМС, СНИЛС и ДМС')
  assert.equal(correct('Снилс 000-000-000 00'), 'СНИЛС 000-000-000 00')
})

test('обычная речь, отрицания, части слов и соседние реплики не меняются', () => {
  for (const text of [
    'Мне снился сон. Вчера снилось море.',
    'Снился.',
    'Номер снился мне дважды.',
    'Это мисс Иванова. Он полез за картой.',
    'Не помню номер.\nСнилось море.',
    'В Томске. ОМСК. Промсвязь. УЗИста вызвали.',
    'Не было полиса. Операция была в мае.',
  ])
    assert.equal(correct(text), text)
})

test('исследования, системы и показатели с контекстом', () => {
  const spoken = 'Не делали э ка гэ, узи, мрт, ка тэ и пэ цэ эр. Нет о эр вэ и.'
  const expected = 'Не делали ЭКГ, УЗИ, МРТ, КТ и ПЦР. Нет ОРВИ.'
  assert.equal(correct(spoken), expected)
  assert.equal(correct(expected), expected)
  assert.equal(
    correct('Откройте карту в мисс. Запись в емиас.'),
    'Откройте карту в МИС. Запись в ЕМИАС.',
  )
  assert.equal(correct('мазок на пэт сэр'), 'мазок на ПЦР')
  assert.equal(
    correct('с операция девяносто восемь процентов'),
    'сатурация девяносто восемь процентов',
  )
  assert.equal(correct('С операция 98%'), 'Сатурация 98%')
  assert.equal(
    correct('С операция 10 мая. Год лёгких тренировок.'),
    'С операция 10 мая. Год лёгких тренировок.',
  )
  assert.equal(correct('В карте указан диагноз Airway.'), 'В карте указан диагноз Airway.')
})

test('лекарства предлагаются для сверки и не заменяются автоматически', () => {
  const text = 'Не принимаю медформен 500 мг. Принимаю Амладипин.'
  assert.equal(correct(text), text)
  assert.deepEqual(medicationSuggestions(text), [
    { index: 12, from: 'медформен', to: 'метформин' },
    { index: text.indexOf('Амладипин'), from: 'Амладипин', to: 'амлодипин' },
  ])
  assert.deepEqual(medicationSuggestions('Принимаю метформин. Снился сон.'), [])
})

test('раздельная запись букв и документы в связной речи', () => {
  assert.equal(correct('Полюс О М С и С Н И Л С.'), 'Полис ОМС и СНИЛС.')
  assert.equal(
    correct('Вот мой полис ОМС, а снился я забыл дома.'),
    'Вот мой полис ОМС, а СНИЛС я забыл дома.',
  )
  assert.equal(correct('Мне этот номер снился.'), 'Мне этот номер снился.')
  assert.equal(correct('Снился, я забыл подробности.'), 'Снился, я забыл подробности.')
  assert.equal(correct('С операция на сто процентов.'), 'С операция на сто процентов.')
})

test('разные варианты распознавания лекарств можно проверять по одному', () => {
  const text = 'Я принимаю медформенный Амладипин. Медформенный.'
  const choices = medicationSuggestions(text)
  assert.deepEqual(
    choices.map(({ to }) => to),
    ['метформин', 'амлодипин', 'метформин'],
  )
  for (const { index, from } of choices) assert.equal(text.slice(index, index + from.length), from)
  assert.equal(correct(text), text)
})
