import React, { useState, useRef, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Calculator,
  Ruler,
  Plus,
  Check,
  ChevronDown,
  ClipboardList,
  Copy,
  FileText,
  FlaskConical,
  HeartPulse,
  HelpCircle,
  Keyboard,
  LoaderCircle,
  MessageSquareText,
  Mic,
  NotebookTabs,
  Pause,
  PenLine,
  Pill,
  Play,
  RotateCcw,
  ShieldCheck,
  Square,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react'
import '@fontsource-variable/manrope'
import './style.css'
import { useVisit } from './useVisit'
import { medicationSuggestions } from './medicalTerms'
import { prompts, cases, sections, readingSteps } from './content'

function Wave({ v }) {
  const bars = [
    3, 5, 4, 7, 14, 8, 5, 10, 17, 25, 11, 8, 18, 30, 20, 11, 15, 37, 50, 28, 17, 35, 61, 76, 46, 28, 45,
    57, 24, 12, 22, 39, 27, 16, 9, 6, 4,
  ]
  const side = (right) => (
    <div className={right ? 'bars right' : 'bars'}>
      {bars.map((h, i) => (
        <i
          key={i}
          style={{
            height: h * (right ? 1 + 0.18 * Math.cos(i * 5) : 1),
            animationDelay: -i * 0.131 + 's',
          }}
        />
      ))}
    </div>
  )
  return (
    <div className={'wave ' + (v.recording || v.demo ? 'active' : '')} style={{ '--level': v.level }}>
      {side(false)}
      <div className="mic">
        {v.loading || v.phase === 'stopping' ? (
          <LoaderCircle className="spin" />
        ) : v.finished ? (
          <Check />
        ) : (
          <Mic />
        )}
      </div>
      {side(true)}
    </div>
  )
}
function LanguagePack({ v }) {
  const { pack, install, retry } = v.speech
  const messages = {
    checking: 'Проверяем поддержку русского языка на устройстве…',
    unavailable:
      'Браузер не подтвердил поддержку встроенного распознавания русского языка на устройстве.',
    downloadable:
      'Для встроенного распознавания нужен русский языковой пакет. Браузер загрузит его по вашему запросу.',
    downloading: 'Браузер загружает русский языковой пакет…',
    installing: 'Дождитесь установки русского языкового пакета…',
    failed: 'Не удалось установить русский языковой пакет.',
  }
  return (
    <div className="pack">
      <p role="status">{messages[pack.state]}</p>
      {pack.state === 'downloadable' && (
        <button className="primary" onClick={install}>
          Установить русский язык
        </button>
      )}
      {['failed', 'installing', 'unavailable'].includes(pack.state) && (
        <button className="secondary" onClick={retry}>
          Проверить ещё раз
        </button>
      )}
      <button className="link" onClick={() => v.chooseMode('tinyasr')}>
        Использовать TinyASR
      </button>
      <button className="link" onClick={() => v.chooseMode('keyboard')}>
        Диктовать с клавиатуры
      </button>
    </div>
  )
}
function KeyboardInput({ v }) {
  return (
    <div className="keyboard-input ym-hide-content">
      <p>Коснитесь поля и нажмите микрофон на клавиатуре телефона. Протокол обновится по мере ввода.</p>
      <p className="notice">
        Клавиатура может отправлять речь в облако. Используйте вымышленные данные.
      </p>
      <textarea
        className="ym-disable-keys"
        lang="ru"
        spellCheck={false}
        autoComplete="off"
        aria-label="Диктовка с клавиатуры"
        value={v.text}
        placeholder="Начните диктовать или вводить текст…"
        onChange={(e) => v.dictate(e.target.value)}
      />
      <button className="primary" disabled={!v.text.trim() || v.finished} onClick={() => v.end()}>
        {v.finished ? 'Протокол уточнён' : 'Завершить диктовку'}
      </button>
    </div>
  )
}
function Recorder({ v }) {
  const { mode, pack } = v.speech
  const modelSize = mode === 'tinyasr' ? '36' : '46'
  const paused = v.phase === 'paused'
  const labels = {
    idle: 'Ожидание',
    loading: 'Загрузка',
    permission: 'Доступ',
    recording: 'Идёт запись',
    paused: 'Пауза',
    demo: 'Демо',
    stopping: 'Обработка',
    finished: 'Завершено',
  }
  const pad = (n) => String(n).padStart(2, '0')
  return (
    <section id="recorder" className="card recorder">
      <div className="row">
        <h2>
          {mode === 'keyboard' && !v.demo ? <Keyboard /> : <AudioLines />}
          {mode === 'keyboard' && !v.demo ? 'Диктовка' : 'Запись разговора'}
        </h2>
        <span role="status" className={'status ' + v.phase}>
          {mode === 'keyboard' && v.phase === 'idle' && v.text ? 'Ввод' : labels[v.phase]}
        </span>
      </div>
      <div className="select engine">
        <select
          aria-label="Способ распознавания"
          value={mode}
          disabled={v.busy}
          onChange={(e) => v.chooseMode(e.target.value)}
        >
          <option value="tinyasr">Telegram TinyASR</option>
          <option value="vosk">Vosk · в браузере</option>
          <option value="device">Встроенное распознавание</option>
          <option value="keyboard">Диктовка с клавиатуры</option>
        </select>
        <ChevronDown />
      </div>
      {mode === 'keyboard' && !v.demo ? (
        <KeyboardInput v={v} />
      ) : mode === 'device' && !v.demo && pack.state !== 'ready' ? (
        <LanguagePack v={v} />
      ) : (
        <>
          <Wave v={v} />
          <div className="timer">
            {pad(Math.floor(v.seconds / 60))}:{pad(v.seconds % 60)}
          </div>
          <div className="actions">
            {v.loading ? (
              <button className="secondary" onClick={v.cancel}>
                Отменить
              </button>
            ) : v.phase === 'stopping' ? (
              <button className="primary" disabled>
                Обрабатываем речь…
              </button>
            ) : v.recording || v.demo || paused ? (
              <>
                {!v.demo && (
                  <button className="secondary" onClick={() => (paused ? v.start() : v.end(true))}>
                    {paused ? <Play /> : <Pause />}
                    {paused ? 'Продолжить' : 'Пауза'}
                  </button>
                )}
                <button className="primary" onClick={() => v.end()}>
                  <Square size={14} fill="currentColor" />
                  Завершить{v.demo ? ' демо' : ''}
                </button>
              </>
            ) : (
              <button className="primary" onClick={v.start}>
                <Mic size={19} />
                {v.finished ? 'Дополнить запись' : 'Начать запись'}
              </button>
            )}
          </div>
          <div className={'caption ' + (v.error ? 'error' : '')} aria-live="polite">
            {v.error ||
              (v.loading
                ? v.phase === 'permission'
                  ? 'Разрешите доступ к микрофону'
                  : `Загружаем ${mode === 'tinyasr' ? 'TinyASR' : 'Vosk'} · ≈ ${modelSize} МБ`
                : v.demo
                  ? 'Демонстрация по тексту без микрофона'
                  : v.recording
                    ? 'Говорите по очереди, делайте паузы'
                    : paused
                      ? 'Микрофон выключен'
                      : v.finished
                        ? v.text
                          ? 'Протокол уточнён. Проверьте заполненные поля.'
                          : 'Речь не распознана. Попробуйте ещё раз.'
                        : mode === 'device'
                          ? 'Русский язык · локально на устройстве'
                          : `При первом запуске загрузится ${mode === 'tinyasr' ? 'TinyASR' : 'модель'} ≈ ${modelSize} МБ`)}
          </div>
        </>
      )}
    </section>
  )
}
function Turn({ pair: [doctor, patient, record] }) {
  return (
    <div className="turn">
      {record && (
        <p>
          <strong>
            <ClipboardList />
            Из карты · прочитайте вслух
          </strong>
          {record}
        </p>
      )}
      {doctor && (
        <p>
          <strong>
            <Stethoscope />
            Врач
          </strong>
          {doctor}
        </p>
      )}
      {patient && (
        <p>
          <strong>
            <UserRound />
            Пациент
          </strong>
          {patient}
        </p>
      )}
    </div>
  )
}
function Guide({ v, expanded, setExpanded }) {
  const reading = useRef(null)
  const script = useRef(null)
  useEffect(() => {
    if (!expanded || !reading.current) return
    reading.current.scrollIntoView({
      block: window.matchMedia('(max-width:830px)').matches ? 'start' : 'nearest',
    })
  }, [expanded])
  useEffect(() => {
    const box = script.current
    if (!box) return
    const current = box.children[v.step]
    if (current) box.scrollTop = current.offsetTop
  }, [expanded, v.step, v.choice, v.dialogue])
  const { choice, choose, step, go } = v
  const example = choice >= 0
  const steps = example ? readingSteps(choice, v.dialogue) : prompts
  const last = step === steps.length - 1
  function switchTo(n) {
    if (n < 0) setExpanded(false)
    choose(n)
    go(0)
  }
  return (
    <section className="card guide">
      <div className="switch">
        {['Свой анамнез', 'Готовые примеры'].map((label, i) => (
          <button
            key={label}
            disabled={v.demo}
            aria-pressed={i === Number(example)}
            onClick={() => switchTo(i - 1)}
          >
            {i ? <NotebookTabs /> : <UserRound />}
            {label}
          </button>
        ))}
      </div>
      {example && (
        <div className="select">
          <select
            aria-label="Пример анамнеза"
            value={choice}
            disabled={v.demo}
            onChange={(e) => switchTo(+e.target.value)}
          >
            {cases.map(({ name }, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </select>
          <ChevronDown />
        </div>
      )}
      {example ? (
        <>
          <div className="formats" role="group" aria-label="Формат примера">
            {['Диалог с врачом', 'Рассказ пациента'].map((label, i) => (
              <button
                key={label}
                disabled={v.demo}
                aria-pressed={v.dialogue === (i === 0)}
                onClick={() => {
                  v.setDialogue(i === 0)
                  go(0)
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="reading" ref={reading} id="reading">
            <div className="row">
              <span>{expanded ? cases[choice].name : `Шаг ${step + 1} из ${steps.length}`}</span>
              <button className="link" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                {expanded ? 'По шагам' : 'Весь текст'}
              </button>
            </div>
            {expanded ? (
              <div
                className="script"
                ref={script}
                role="region"
                aria-label="Полный текст сценария"
                tabIndex={0}
              >
                {steps.map((pair, i) => (
                  <Turn key={i} pair={pair} />
                ))}
              </div>
            ) : (
              <Turn pair={steps[step]} />
            )}
          </div>
        </>
      ) : (
        <div className="hint">
          <span>
            Вопрос {step + 1} из {steps.length}
          </span>
          <h3>{prompts[step][0]}</h3>
          <p>{prompts[step][1]}</p>
          <img src="./doctor.svg" alt="" />
        </div>
      )}
      {!expanded && (
        <div className="steps row">
          <button disabled={v.demo || !step} onClick={() => go(step - 1)}>
            <ArrowLeft />
            Назад
          </button>
          <div className="dots">
            {steps.map((_, i) => (
              <button
                aria-label={'Шаг ' + (i + 1)}
                aria-current={i === step ? 'step' : undefined}
                key={i}
                disabled={v.demo}
                onClick={() => go(i)}
              />
            ))}
          </div>
          <button
            disabled={v.demo}
            onClick={() => (last && v.recording ? v.end() : go((step + 1) % steps.length))}
          >
            {!last ? 'Далее' : v.recording ? 'Завершить' : 'Сначала'}
            <ArrowRight />
          </button>
        </div>
      )}
    </section>
  )
}
function Transcript({ v, open }) {
  const box = useRef()
  useEffect(() => {
    if (v.busy) box.current.scrollTop = box.current.scrollHeight
  }, [v.text])
  return (
    <section className="card transcript ym-hide-content">
      <div className="row">
        <h2>
          <MessageSquareText />
          Расшифровка
        </h2>
        <button className="link" disabled={v.busy} onClick={() => open('text')}>
          {v.text ? (
            <>
              <PenLine />
              Изменить
            </>
          ) : (
            <>
              <Keyboard />
              Ввести текст
            </>
          )}
        </button>
      </div>
      <div ref={box} className={v.text ? 'words' : 'words empty'}>
        {v.text || 'Здесь появится текст разговора'}
      </div>
      {v.original && (
        <details className="dictionary">
          <summary>Текст до коррекции</summary>
          <div className="original">{v.original}</div>
        </details>
      )}
      {!v.busy && medicationSuggestions(v.text).length > 0 && (
        <button className="link review" onClick={() => open('text')}>
          <Pill /> Проверить названия препаратов
        </button>
      )}
    </section>
  )
}

function Field({ field: [key, name, unit], v }) {
  const value = v.fields[key] || ''
  if (key === 'bmi')
    return (
      <div className="calculation" title="Индекс массы тела = вес (кг) / рост² (м²)">
        <Calculator aria-hidden="true" />
        <strong>ИМТ</strong>
        <span>Авторасчёт</span>
        <output aria-label={name} htmlFor="height weight">
          {value ? value.replace('.', ',') : '—'}
        </output>
        <small>{unit}</small>
      </div>
    )
  if (key === 'oxygen' && !value && !v.showOxygen)
    return (
      <button className="add-oxygen" onClick={v.revealOxygen}>
        <Plus aria-hidden="true" /> Добавить SpO₂
      </button>
    )
  const props = {
    id: key,
    className: 'ym-disable-keys',
    'aria-label': name,
    onFocus: key === 'oxygen' ? v.revealOxygen : undefined,
    autoFocus: key === 'oxygen' && v.showOxygen && !value,
    placeholder: '—',
    value,
    onChange: (e) => v.edit(key, e.target.value),
  }
  return (
    <label className={'field ' + (value ? 'filled' : '')}>
      <span>{name}</span>
      {unit ? (
        <div className="input">
          <input {...props} inputMode={key === 'bp' ? 'text' : 'decimal'} />
          <small>{unit}</small>
        </div>
      ) : (
        <textarea
          rows={1}
          {...props}
          ref={(el) => {
            if (el) {
              el.style.height = 'auto'
              el.style.height = el.scrollHeight + 2 + 'px'
            }
          }}
        />
      )}
    </label>
  )
}
const icons = [Stethoscope, Ruler, HeartPulse, FlaskConical, ClipboardList, Pill, UserRound]
function Group({ item: [title, fields], index, v }) {
  const Icon = icons[index]
  const [expanded, toggle] = useState(index < 3)
  const amount = fields.filter(([key]) => key !== 'bmi' && v.fields[key]?.trim()).length
  return (
    <div className="group">
      <button aria-expanded={expanded} onClick={() => toggle(!expanded)}>
        <Icon />
        {title}
        {amount > 0 && <b>{amount}</b>}
        <ChevronDown className="chevron" />
      </button>
      {expanded && (
        <div className={'fields g' + index}>
          {fields.map((f) => (
            <Field key={f[0]} field={f} v={v} />
          ))}
        </div>
      )}
    </div>
  )
}
function protocolText(fields) {
  return sections
    .map(([title, items]) => {
      const lines = items
        .filter(([key]) => fields[key]?.trim())
        .map(([key, label, unit]) => {
          if (key === 'bmi') return 'ИМТ (расчёт): ' + fields[key].replace('.', ',') + ' ' + unit
          return label + ': ' + fields[key] + (unit ? ' ' + unit : '')
        })
      return lines.length ? [title, ...lines].join('\n') : ''
    })
    .filter(Boolean)
    .join('\n\n')
}

const Protocol = React.memo(
  function Protocol({ v, open }) {
    const [copied, mark] = useState(false)
    async function copy() {
      try {
        await navigator.clipboard.writeText(protocolText(v.fields))
        mark(true)
        setTimeout(() => mark(false), 1800)
      } catch {
        open('copy')
      }
    }
    return (
      <section id="protocol" className="card protocol ym-hide-content">
        <div className="row">
          <h2>
            <FileText />
            Протокол приёма
          </h2>
          <button
            className="copy"
            disabled={!v.count}
            aria-label="Скопировать протокол"
            title="Скопировать протокол"
            onClick={copy}
          >
            {copied ? (
              <>
                <Check />
                Скопировано
              </>
            ) : (
              <>
                <Copy />
                <span>Копировать</span>
              </>
            )}
          </button>
        </div>
        {sections.map((item, i) => (
          <Group key={i} item={item} index={i} v={v} />
        ))}
      </section>
    )
  },
  (prev, next) => prev.v.fields === next.v.fields && prev.v.showOxygen === next.v.showOxygen,
)
function Modal({ kind, close, v }) {
  const dialog = useRef()
  const [entry, type] = useState(v.text)
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  const help = kind === 'help',
    edit = kind === 'text',
    reset = kind === 'reset'
  const suggestions = edit ? medicationSuggestions(entry) : []
  return (
    <dialog
      className={edit || kind === 'copy' ? 'ym-hide-content' : undefined}
      ref={dialog}
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div>
        <div className="row">
          <h2>
            {
              {
                help: 'Как это работает',
                text: 'Текст разговора',
                reset: 'Новый приём',
                demo: 'Запустить демо?',
                copy: 'Скопируйте текст вручную',
              }[kind]
            }
          </h2>
          <button aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </div>
        {help ? (
          <>
            <p>
              В «Готовых примерах» выберите случай и формат. Прочитайте рассказ пациента или разыграйте
              диалог с врачом. Показатели из карты зачитайте отдельно. Кнопка «Весь текст» покажет
              сценарий целиком. Для пробы без микрофона запустите текстовое демо.
            </p>
            <p>
              Нажмите «Начать запись» и разрешите доступ к микрофону. Отвечайте на вопросы, переключая их
              кнопкой «Далее», или разыграйте приём вдвоём. Говорите по очереди и называйте показатели
              вместе с числами.
            </p>
            <p>
              По умолчанию выбран Telegram TinyASR. Оба движка, TinyASR и Vosk, работают в браузере. TinyASR
              уточняет текст после пауз. Аудио в Telegram не передаётся. Встроенное распознавание
              использует русский языковой пакет устройства, если браузер поддерживает локальный режим.
              Для диктовки через клавиатуру нажмите её микрофон самостоятельно.
            </p>
            <p>
              Медицинский словарь исправляет сокращения в завершённых фразах. Раскройте «Текст до
              коррекции», чтобы сверить изменения. Подсказки по лекарствам применяются вручную.
            </p>
            <p>
              Голоса не разделяются. Правила выделяют факты из общего текста и при завершении повторно
              проверяют ответы с учётом вопросов. Ручные исправления полей имеют приоритет.
            </p>
            <p>
              Используйте вымышленные данные. Приложение обрабатывает речь и текст на устройстве.
              При диктовке клавиатура может использовать облачные сервисы. После перезагрузки протокол
              исчезнет. Проверяйте все поля, особенно лекарства, числа и отрицания.
            </p>
            <p>
              На GitHub Pages Яндекс Метрика записывает действия на странице. В Вебвизоре скрыты
              расшифровка, протокол и содержимое полей ввода.
            </p>
          </>
        ) : edit ? (
          <>
            <p>
              Разделяйте реплики переносом строки. После сохранения поля обновятся с учётом ваших ручных
              правок.
            </p>
            <textarea
              className="ym-disable-keys"
              aria-label="Текст разговора"
              placeholder="У меня кашель и насморк. Болею три дня…"
              value={entry}
              onChange={(e) => type(e.target.value)}
            />
            {suggestions.length > 0 && (
              <div className="suggestions">
                <p>Сверьте название препарата. Нажмите на верный вариант, чтобы заменить его в тексте.</p>
                {suggestions.map(({ index, from, to }) => (
                  <button
                    className="link"
                    key={index}
                    onClick={() => type(entry.slice(0, index) + to + entry.slice(index + from.length))}
                  >
                    {from} → {to}
                  </button>
                ))}
              </div>
            )}
            <button
              className="primary"
              onClick={() => {
                v.correct(entry.trim())
                close()
              }}
            >
              Обновить протокол
            </button>
          </>
        ) : kind === 'copy' ? (
          <textarea
            className="ym-disable-keys"
            readOnly
            onFocus={(e) => e.target.select()}
            value={protocolText(v.fields)}
          />
        ) : (
          <>
            <p>Текущая расшифровка и заполненные поля будут удалены.</p>
            <div className="actions">
              <button className="secondary" onClick={close}>
                Отмена
              </button>
              <button
                className="primary"
                onClick={() => {
                  reset ? v.reset() : v.play()
                  close()
                }}
              >
                {reset ? 'Начать заново' : 'Запустить демо'}
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}
function App() {
  const v = useVisit()
  const [modal, open] = useState('')
  const [expanded, setExpanded] = useState(false)
  return (
    <>
      <header>
        <div className="container row">
          <div className="brand">
            <img src="./logo.svg" alt="" />
            Анамнез
          </div>
          <div className="privacy">
            <ShieldCheck />
            {v.speech.mode === 'keyboard' ? 'Ввод с клавиатуры' : 'Обработка на устройстве'}
          </div>
          <button aria-label="Как это работает" onClick={() => open('help')}>
            <HelpCircle />
            <span>Как это работает</span>
          </button>
        </div>
      </header>
      <main className="container">
        <div className="intro row">
          <div>
            <h1>Приём пациента</h1>
            <p>Говорите в микрофон, и помощник заполнит протокол по ходу разговора.</p>
          </div>
          <div className="tools">
            <button
              className="secondary"
              disabled={v.busy}
              onClick={() => (v.dirty ? open('demo') : v.play())}
            >
              <Play size={16} />
              Запустить демо
            </button>
            <button
              className="secondary reset"
              disabled={v.busy}
              onClick={() => (v.dirty ? open('reset') : v.reset())}
              aria-label="Новый приём"
              title="Новый приём"
            >
              <RotateCcw />
            </button>
          </div>
        </div>
        <div className={expanded ? 'layout reading-mode' : 'layout'}>
          <div className="left">
            <Recorder v={v} />
            <Guide v={v} expanded={expanded} setExpanded={setExpanded} />
            {(v.speech.mode !== 'keyboard' || v.demo) && <Transcript v={v} open={open} />}
          </div>
          <Protocol v={v} open={open} />
        </div>
        {(expanded || v.recording || v.demo || v.finished || v.phase === 'paused') && (
          <nav className="mobile-links">
            <a href="#recorder">
              <AudioLines />К записи
            </a>
            {expanded && <a href="#reading">К тексту</a>}
            <a href="#protocol">
              <FileText />
              Протокол <b>{v.count}</b>
            </a>
          </nav>
        )}
        <footer>
          <Activity />
          Демонстрационная версия. Проверьте данные перед использованием.
          <a
            href="https://github.com/AlexandrYZ/doctor-voice-assistant"
            target="_blank"
            rel="noopener noreferrer"
          >
            Исходный код
          </a>
          <a href="./NOTICE.txt" target="_blank" rel="noopener noreferrer">
            Лицензии
          </a>
        </footer>
      </main>
      {modal && <Modal kind={modal} close={() => open('')} v={v} />}
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
