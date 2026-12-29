import { useEffect, useMemo, useState, useRef } from 'react'
import { extract, withBMI } from './extract'
import { demoFor } from './content'
import { capture } from './audio'
import { captureDevice } from './deviceSpeech'
import { useDeviceSpeech } from './useDeviceSpeech'
import { correctMedicalTerms } from './medicalTerms'

function joinText(previous, next) {
  return [previous, next].filter(Boolean).join('\n')
}

export function useVisit() {
  const [phase, status] = useState('idle')
  const [error, warn] = useState('')
  const [{ transcript, original }, setTranscript] = useState({ transcript: '', original: '' })
  const [partial, draft] = useState('')
  const [edits, save] = useState({})
  const [seconds, time] = useState(0)
  const [level, meter] = useState(0)
  const [step, go] = useState(0)
  const [choice, choose] = useState(-1)
  const [dialogue, setDialogue] = useState(true)
  const speech = useDeviceSpeech()
  const stop = useRef()
  const running = useRef()
  const demo = phase === 'demo'
  const recording = phase === 'recording'
  const finished = phase === 'finished'
  const loading = phase === 'loading' || phase === 'permission'
  const busy = demo || recording || loading || phase === 'stopping'
  const text = joinText(transcript, partial)
  const fields = useMemo(
    () => withBMI({ ...extract(text, finished), ...edits }),
    [text, finished, edits],
  )
  const count = Object.keys(fields).filter((key) => key !== 'bmi' && fields[key].trim()).length
  const [showOxygen, setShowOxygen] = useState(false)
  const dirty = Boolean(text || count || seconds || Object.keys(edits).length)
  function write(text) {
    setTranscript({ transcript: text, original: text })
  }
  function append(raw, corrected = raw) {
    if (raw)
      setTranscript((old) => ({
        transcript: joinText(old.transcript, corrected),
        original: joinText(old.original, raw),
      }))
    draft('')
  }
  useEffect(() => {
    if (!recording && !demo) return
    const timer = setInterval(() => time((s) => s + 1), 1000)
    return () => clearInterval(timer)
  }, [recording, demo])
  useEffect(() => {
    const leave = () => {
      if (!running.current) return
      running.current.abort()
      running.current = null
      draft('')
      meter(0)
      status('idle')
    }
    window.addEventListener('pagehide', leave)
    return () => window.removeEventListener('pagehide', leave)
  }, [])
  function cancel() {
    running.current?.abort()
    running.current = null
    status(phaseBeforeStart.current)
  }
  function reset() {
    setShowOxygen(false)
    cancel()
    status('idle')
    warn('')
    write('')
    draft('')
    save({})
    time(0)
    meter(0)
    go(0)
  }
  const phaseBeforeStart = useRef('idle')
  async function start() {
    const native = speech.mode === 'device'
    if (native && speech.pack.state !== 'ready') return
    phaseBeforeStart.current = phase
    const controller = new AbortController()
    running.current = controller
    warn('')
    status('loading')
    try {
      const listen = native ? captureDevice : capture
      stop.current = await listen({
        mode: speech.mode,
        quality: speech.pack.quality,
        signal: controller.signal,
        onReady: () => status('permission'),
        onLevel: meter,
        onText: (t, final) => (final ? append(t, correctMedicalTerms(t)) : draft(t)),
        onEnd: (message) => {
          warn(message)
          draft('')
          meter(0)
          status('paused')
        },
      })
      if (!controller.signal.aborted) status('recording')
    } catch (e) {
      if (controller.signal.aborted) return
      warn(e.message)
      status(phase)
    }
  }
  async function end(pause = false) {
    if (demo) {
      cancel()
      draft('')
    }
    if (recording) {
      status('stopping')
      await stop.current()
      running.current = null
      meter(0)
    }
    status(pause ? 'paused' : 'finished')
  }
  function play() {
    reset()
    const controller = new AbortController()
    running.current = controller
    status('demo')
    const index = Math.max(0, choice)
    const asDialogue = choice < 0 || dialogue
    choose(index)
    setDialogue(asDialogue)
    const lines = demoFor(index, asDialogue)
    let i = 0,
      n = 0
    const timer = setInterval(() => {
      const turn = lines[i]
      if (!turn) {
        clearInterval(timer)
        running.current = null
        status('finished')
        return
      }
      go(turn.step)
      const line = turn.text
      n += 7
      if (n >= line.length) {
        append(line)
        i++
        n = 0
      } else draft(line.slice(0, n))
    }, 145)
    controller.signal.addEventListener('abort', () => clearInterval(timer))
  }
  return {
    phase,
    speech,
    chooseMode: (next) => {
      warn('')
      speech.choose(next)
    },
    dictate: (value) => {
      write(value)
      draft('')
      warn('')
      status('idle')
    },
    error,
    text,
    original: original !== transcript ? original : '',
    fields,
    showOxygen,
    revealOxygen: () => setShowOxygen(true),
    step,
    go,
    choice,
    choose,
    dialogue,
    setDialogue,
    count,
    dirty,
    seconds,
    level,
    loading,
    busy,
    demo,
    recording,
    finished,
    edit: (key, value) => save((prev) => ({ ...prev, [key]: value })),
    correct: (t) => {
      write(t)
      warn('')
      status('finished')
    },
    reset,
    start,
    end,
    cancel,
    play,
  }
}
