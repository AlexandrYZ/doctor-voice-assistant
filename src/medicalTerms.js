// JavaScript's \b does not delimit Cyrillic words. Never match inside a name or ID.
function whole(pattern) {
  return new RegExp(String.raw`(?<![\p{L}\p{N}_])(?:${pattern.source})(?![\p{L}\p{N}_])`, 'giu')
}

// Expand spoken initials first so later rules can use the normalized context.
const dictionary = [
  [/омс|о[ -]м[ -]с|о[ -]+эм[ -]+эс/, 'ОМС'],
  [/дмс|д[ -]м[ -]с|дэ[ -]+эм[ -]+эс/, 'ДМС'],
  [/снилс|снил[ -]с|с н и л с|эс эн и эл эс/, 'СНИЛС'],
  [/мис|эм и эс/, 'МИС'],
  [/емиас|е ми ас/, 'ЕМИАС'],
  [/экг|э ка гэ/, 'ЭКГ'],
  [/узи|у зэ и/, 'УЗИ'],
  [/мрт|эм эр тэ/, 'МРТ'],
  [/кт|ка тэ/, 'КТ'],
  [/пцр|пэ цэ эр/, 'ПЦР'],
  [/орви|о эр вэ и/, 'ОРВИ'],
  [/оак|о а ка/, 'ОАК'],
  [/оам|о а эм/, 'ОАМ'],
  [/чсс|чэ эс эс/, 'ЧСС'],
  [/имт|и эм тэ/, 'ИМТ'],
  [/ээг|э э гэ/, 'ЭЭГ'],
  [/фгдс|эф гэ дэ эс/, 'ФГДС'],
  [/хобл/, 'ХОБЛ'],
  [/поле св(?:оей|оя) (?:мэс|моя с)/, 'полис ОМС'],
  [/(по)(?:лез|люс) (ОМС|ДМС)/, '$1лис $2'],
  [/(ОМС|ДМС) из нилс/, '$1 и СНИЛС'],
  [
    /(назовите номер|укажите номер|ОМС и|ДМС и|паспорт и) снил(?:ось|ся)(?=$|[.,!?;:]| +\d)/,
    '$1 СНИЛС',
  ],
  [/(номер) снилось(?=$|[.,!?;:]| +\d)/, '$1 СНИЛС'],
  [/((?:ОМС|ДМС),? а) снился(?= (?:я )?(?:забыл|потерял|оставил)[аи]?(?![а-яё]))/, '$1 СНИЛС'],
  [/(карт[ауе]|запись|данные|результаты) в мисс/, '$1 в МИС'],
  [/(мазок|анализ|тест) на пэт сэр/, '$1 на ПЦР'],
  [
    /с операция(?= +(?:\d{2,3} *(?:%|процент)|(?:сто|(?:семьдесят|восемьдесят|девяносто)(?: +[а-яё]+)?) +процент))/,
    (word) => (word.startsWith('С') ? 'Сатурация' : 'сатурация'),
  ],
].map(([pattern, replacement]) => [whole(pattern), replacement])

export function correctMedicalTerms(text) {
  for (const [pattern, replacement] of dictionary) text = text.replace(pattern, replacement)
  return text
}

// Never insert a drug into the record without a manual choice.
const medications = [
  [whole(/медформен(?:ный)?|митформ[ие]н|метформен|медформин|мет формин/), 'метформин'],
  [whole(/амладипин|амладибин|амло дипин/), 'амлодипин'],
  [whole(/максицелин|амоксицилин|амокси циллин/), 'амоксициллин'],
  [whole(/парацетам|парацетомол|пара цетамол/), 'парацетамол'],
  [whole(/ибупрофин|ибу профен|лыбу профин/), 'ибупрофен'],
]

export function medicationSuggestions(text) {
  const suggestions = []
  for (const [pattern, to] of medications) {
    for (const match of text.matchAll(pattern)) {
      suggestions.push({ index: match.index, from: match[0], to })
    }
  }
  return suggestions.sort((a, b) => a.index - b.index)
}
