import { useState, useEffect, useRef } from 'react'
import { localRecognizer, checkRussian, installRussian } from './deviceSpeech'

export function useDeviceSpeech() {
  const operation = useRef(0)
  const [mode, select] = useState('tinyasr')
  const [pack, setPack] = useState({ state: 'checking' })
  const [revision, refresh] = useState(0)
  useEffect(() => {
    if (mode !== 'device') return
    let active = true,
      timer
    async function probe() {
      const result = await checkRussian(localRecognizer())
      if (!active) return
      setPack(result)
      if (result.state === 'downloading') timer = setTimeout(probe, 2500)
    }
    probe()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [mode, revision])
  function retry() {
    operation.current++
    setPack({ state: 'checking' })
    refresh((n) => n + 1)
  }
  async function install() {
    const id = ++operation.current
    setPack({ state: 'installing' })
    try {
      const installed = await installRussian(localRecognizer(), pack.quality)
      if (operation.current !== id) return
      if (installed) return retry()
    } catch {
      // The user may have declined the system dialog or changed the input mode.
    }
    if (operation.current === id) setPack({ state: 'failed' })
  }
  return {
    mode,
    pack,
    install,
    retry,
    choose(next) {
      if (next === mode) return
      operation.current++
      select(next)
      setPack({ state: 'checking' })
    },
  }
}
