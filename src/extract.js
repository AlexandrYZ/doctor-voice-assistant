// Keep the original transcript intact. Numbers and punctuation are normalized on a copy.
const words = new Map()
for (const [start, step, names] of [
  [
    0,
    1,
    'ноль один два три четыре пять шесть семь восемь девять десять одиннадцать двенадцать тринадцать четырнадцать пятнадцать шестнадцать семнадцать восемнадцать девятнадцать',
  ],
  [20, 10, 'двадцать тридцать сорок пятьдесят шестьдесят семьдесят восемьдесят девяносто'],
  [100, 100, 'сто двести триста четыреста пятьсот шестьсот семьсот восемьсот девятьсот'],
  [1, 1, 'одна две'],
])
  names.split(' ').forEach((word, i) => words.set(word, start + step * i))

export function numbers(text) {
  const parts = []
  let number = null,
    previous = 0
  for (const word of text.split(/\s+/)) {
    const value = words.get(word)
    if (value == null) {
      parts.push(word)
      number = null
    } else {
      if (
        number !== null &&
        ((previous >= 100 && value < 100) || (previous >= 20 && previous < 100 && value < 10))
      ) {
        parts.pop()
        number += value
      } else number = value
      parts.push(number)
      previous = value
    }
  }
  return parts
    .join(' ')
    .replace(/(\d+) (?:цел(?:ых|ая) |и |запятая |точка )(\d)(?: десятых)?(?!\d)/g, '$1.$2')
    .replace(/(\d+) с половиной/g, '$1.5')
}

const measures = {
  height: [/(?:рост(?:ом|а)?|высота) *(?:у меня |составляет )?(\d{2,3}(?:\.\d+)?)/, 40, 250],
  weight: [/(?:вес(?:ом|а)?|вешу|масса тела) *(?:у меня |составляет )?(\d{1,3}(?:\.\d+)?)/, 1, 500],
  temp: [
    /температур[аыуе]?(?: тела)? *(?:у меня |до |была |сейчас |поднялась до )*(\d\d(?:[. ]\d)?)(?!\d)/,
    30,
    45,
  ],
  bp: [/(?:давлени[еияю]|ад) *(?:у меня |было |и |сейчас )*(\d{2,3}) *(?:на|\/| ) *(\d{2,3})/, 40, 300],
  pulse: [/(?:пульс|чсс|сердцебиение) *(?:у меня )?(\d{2,3})/, 20, 300],
  oxygen: [
    /(?:сатураци[яи](?: крови)?(?: кислородом)?|spo[2₂]|насыщение крови кислородом) *(?:была |сейчас |составляет )*(\d{2,3})(?!\d)/,
    1,
    100,
  ],
  rr: [/(?:частота (?:дыхания|дыхательных движений)|чдд) *(\d{1,2})/, 1, 99],
  hb: [/гемоглобин(?:а)? *(\d{2,3})/, 10, 300],
  glucose: [/(?:глюкоз[аы]|сахар)(?: в крови)? *(\d{1,2}(?:[. ]\d)?)(?!\d)/, 0, 60],
  age: [/(?:мне|возраст|пациенту) *(\d{1,3})/, 1, 120],
}

const labels = {
  secondary: 'сопутствующий диагноз',
  diagnosis: '(?:основной )?диагноз',
  profile: 'профиль помощи',
  department: 'отделение',
  doctor: 'врач',
  plan: 'назначения|назначаю|рекомендации|рекомендую|назначено',
  assessment: 'оценка глюкозы',
  condition: 'общее состояние',
  exam: 'объективный статус|объективно|при осмотре|осмотр',
  address: 'адрес(?: регистрации)?',
  payment: 'источник оплаты',
  phone: 'телефон',
  complaints: 'жалобы(?: на)?',
  history: 'анамнез заболевания',
  allergy: 'аллерги[яиюей]+',
  chronic: 'хронически[хе] (?:заболевани[яй]|болезн[ией]+)',
  meds: '(?:лекарства |препараты )?(?:не )?принима[юл][а]?|лекарства|препараты|пью',
}
const heading = new RegExp('^(' + Object.values(labels).join('|') + ')(?: |$)')
const labelPatterns = Object.entries(labels).map(([key, val]) => [
  key,
  new RegExp('^(?:' + val + ')(?: |$)'),
])
// Consume complete headings so "сопутствующий диагноз" stays a single label.
const boundary = new RegExp(
  '(?:^| )(?:' +
    Object.values(labels).join('|') +
    '|рост|вес|пульс|температура|давлени[ею]|болею|симптомы появились|гемоглобин|глюкоза|сатурация|частота дыхания)(?= |$)',
  'g',
)
function clauses(line) {
  if (/^от боли .*не принима/.test(line)) return [line]
  let start = 0
  const chunks = []
  for (const match of line.matchAll(boundary)) {
    const before = line.slice(start, match.index)
    if (
      !before ||
      /(?:^| )(?:не|на|от|для|повышенная|нет|какие|принимаю|гликированный|гликированного)$/.test(before)
    )
      continue
    // A repeat examination is part of the plan, not a new examination result.
    if (match[0].trim() === 'осмотр' && /(?:назначаю|рекомендую|повторный|контрольный)/.test(before))
      continue
    if (
      match[0].trim() === 'пульс' &&
      /^пульс (?:ритмичный|неритмичный)/.test(line.slice(match.index).trim())
    )
      continue
    if (!/^(?:сегодня |сейчас )?(?:натощак|на приеме)$/.test(before))
      chunks.push(before.replace(/ и$/, ''))
    start = match.index + 1
  }
  return [...chunks, line.slice(start)]
}
const symptom =
  /бол(?:ит|ят|ь(?!ше|ниц|шой|ной)|евая|и )|каш[еял]|насморк|тошн|рвот|слабост|головокруж|озноб|одышк|залож|чихан|чешутся|слезятся|сыпь|зуд|усталост|дискомфорт|изжог|жжен|беспокоит|кружится|диаре|першит|отек|ломит|чувствую|жалуется|ощущаю|шум в ушах|звон в ушах|мутит|изменил[а-я]* аппетит|не могу|бессонниц|плохо сплю|неме[етю]|онемени|не хватает воздуха|тяжело дышать|темнеет в глазах|сознание не терял|с мочеиспусканием|глотаю|черного стула|свиста нет|в виске|отдышат|не вращается|резь|повышенная температура/
const course =
  /вчера|позавчера|сегодня|назад|начал|появил|(?:^| )дн(?:я|ей|и|ем)(?: |$)|день|недел|месяц|(?:^| )час(?:а|ов)?(?![а-я])|болею|хуже|лучше|усилива|прошл[аои]|впервые|с утра|сдавал[аи]? в |полгода|обильнее|пропускаю|третью весну/
const question =
  /^(?:а )?(?:с чего |нет ли |больно глотать|изменилось ли |удалось ли |можно уточнить|бывали |было ли |что |на что |с чем вы |по какому поводу |это впервые|уточните |подскажите |сохранил(?:ся|ись) |как |как(?:ая|ой|ие|ов|ое|ую) |есть ли|когда |сколько |где |чем |давно |назовите|расскажите|вы |у вас |бывает ли|были ли|принимаете|измеряли|ваш[аи]? )/
function context(q) {
  // Compound questions cannot safely supply one shared label for a short answer.
  if (/заболевани|болезн/.test(q) && /аллерг|лекарств|реакци/.test(q)) return

  for (const [key, re] of Object.entries({
    temp: /температур/,
    bp: /давлени/,
    oxygen: /сатураци|spo[2₂]/,
    pulse: /пульс/,
    height: /рост/,
    weight: /вес/,
    age: /лет|возраст/,
    allergy: /аллерг/,
    meds: /принима|лекарств/,
    chronic: /хронич/,
    history: /давно|когда|болеете/,
    complaints: /беспокоит|болит|жалоб/,
  }))
    if (re.test(q)) return key
}

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
export function extract(transcript, refine = false) {
  const fields = {}
  let expected, lastMeasure, askedSymptom
  function put(key, value, append = false) {
    let clean = value
      .trim()
      .replace(/^(?:у меня |меня беспокоит |беспокоит |я |и )/, '')
      .trim()
    if (!clean) return
    clean = cap(clean)
    const old = fields[key]
    if (append && old) {
      if (old.split('; ').includes(clean)) return
      clean = old + '; ' + clean
    }
    fields[key] = clean
  }
  const lines = transcript
    .toLowerCase()
    .replaceAll('ё', 'е')
    .replace(
      /(что вас беспокоит|на что жалуетесь|как давно болеете|какая у вас температура|какое у вас давление|какой у вас рост|какой у вас вес|какие лекарства принимаете(?: постоянно|(?! постоянно))|есть ли аллергия) +/g,
      '$1?\n',
    )
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/([.!?])(?!\d)/g, '$1\n')
    .split(/[\n;]+/)
  for (let line of lines) {
    line = line.trim().replace(/^(?:врач|пациент|из карты):\s*/, '')
    if (
      !line ||
      /^(?:добрый день|здравствуйте|доброе утро|на следующей встрече|давайте |записывайте |обсудим |вы говорили )/.test(
        line,
      )
    )
      continue
    const ask = line.endsWith('?')
    line = numbers(line.replace(/[!?]$/, '').replace(/\.$/, '').replace(/[:,—]/g, ' ').trim())
    if (refine && askedSymptom && /^(да|нет)$/.test(line)) {
      put('complaints', askedSymptom + ' — ' + line, true)
      askedSymptom = null
      expected = null
      continue
    }
    askedSymptom = null
    const inverted = /^(?:аллерги[ия]|кашель|насморк|одышка|боли в [а-я]+) (?:есть|были|был|была)$/.test(
      line,
    )
    if (
      ask ||
      inverted ||
      (question.test(line) && !/^когда (?:резко |встаю|ложусь)/.test(line) && !/\d/.test(line))
    ) {
      if (symptom.test(line) && !/беспокоит|где |когда |какая |как |принима/.test(line)) {
        askedSymptom = line
          .replace(/^(?:есть ли |у вас |были ли )/, '')
          .replace(/ (?:есть|были|был|была)$/, '')
      }
      lastMeasure = null
      expected = context(line)
      continue
    }
    // At completion, reconcile short replies across turn boundaries.
    const correction = refine && /^(?:нет )?(?:точнее|поправка|вернее) \d/.test(line)
    const reply = refine ? (correction ? lastMeasure : expected) : null
    if (correction) line = line.replace(/^.*?(\d)/, '$1')
    lastMeasure = null
    expected = null
    if (reply && measures[reply] && /^\d/.test(line))
      line =
        {
          height: 'рост',
          weight: 'вес',
          bp: 'давление',
          temp: 'температура',
          age: 'мне',
          pulse: 'пульс',
          oxygen: 'сатурация',
          rr: 'чдд',
          glucose: 'глюкоза',
          hb: 'гемоглобин',
        }[reply] +
        ' ' +
        line
    if (
      refine &&
      !line.includes('не принима') &&
      labelPatterns.some(([, re]) => re.test(line)) &&
      heading.exec(line)?.[0] === line
    ) {
      expected = labelPatterns.find(([, re]) => re.test(line))[0]
      continue
    }
    if (refine && /^(рост|вес|температура|давление|пульс)$/.test(line)) {
      expected = context(line)
      continue
    }
    const normalized = line

      .replace(/^аллергии на лекарства (?:нет|не было)$/, 'аллергии нет')
      .replace(/^(?:еще у меня |у меня |мой |моя |я )/, '')
      .replace(/нет аллергии/g, 'аллергии нет')
      .replace(/нет хронических заболеваний/g, 'хронических заболеваний нет')
      .replace(/(?:точнее|поправка|нет вернее) /g, '')
    const oneTime = /^(?:вчера |сегодня |утром |вечером )?(?:я )?принял[аи]? .+/.test(normalized)
    if (oneTime) {
      put('meds', normalized, true)
      continue
    }
    let first = true
    for (const part of clauses(normalized)) {
      const hint = first ? reply : null
      first = false
      let measured = false
      for (const [key, [re, min, max]] of Object.entries(measures)) {
        const m = part.match(re)
        if (!m) continue
        const v = Number(m[1].replace(' ', '.'))
        if (v < min || v > max || (key === 'bp' && (+m[2] < 10 || +m[2] > 200))) continue
        fields[key] = key === 'bp' ? v + '/' + m[2] : String(v)
        measured = true
        lastMeasure = key
      }
      if (measured && !symptom.test(part)) continue
      if (
        /^(?:после него |при наклоне |когда резко |в смену |от боли |стало легче|после нее )/.test(part)
      ) {
        put('history', part, true)
        continue
      }
      const label = labelPatterns.find(([, re]) => re.test(part))
      if (label) {
        const [key, re] = label
        let value = part.replace(re, '')
        if (key === 'meds' && /не принима/.test(part)) value = 'Не принимаю'
        if (key === 'allergy' && /^(нет|отрицаю)$/.test(value)) value = 'Нет'
        put(key, value, ['exam', 'plan', 'complaints', 'history', 'meds'].includes(key))
        continue
      }
      if (
        /^(?:гипертония|астма|хронический гастрит|гипотиреоз|(?:есть )?(?:сахарный )?диабет|страдаю |болею с детства)/.test(
          part,
        )
      ) {
        put('chronic', part, true)
        continue
      }
      const history = course.test(part)
      const complaint = symptom.test(part)
      if (history) {
        const duration = part.match(
          /^(?:болей|болею|уже|болен) (?:уже )?(\d+ (?:дня|дней|день|недели|недель|неделю|часа|часов))$/,
        )
        put('history', refine && duration ? 'Длительность — ' + duration[1] : part, true)
      }
      if (complaint && (!history || !fields.complaints)) put('complaints', part, true)
      if (!history && !complaint && hint && !measures[hint] && part !== 'да') put(hint, part, true)
      else if (
        !history &&
        !complaint &&
        !hint &&
        !measured &&
        /^у меня /.test(line) &&
        part.length > 4 &&
        !/^\d/.test(part)
      )
        put('complaints', part, true)
    }
  }
  return fields
}

export function withBMI(fields) {
  const h = Number(fields.height?.replace(',', '.')) / 100
  const w = Number(fields.weight?.replace(',', '.'))
  const valid = h >= 0.4 && h <= 2.5 && w >= 1 && w <= 500
  return { ...fields, bmi: valid ? (w / (h * h)).toFixed(1) : '' }
}
