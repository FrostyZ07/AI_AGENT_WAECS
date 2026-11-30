'use client'

import { useEffect, useRef, useState } from 'react'
import { Square, Volume2 } from 'lucide-react'
import { speak, speechSupported, stopSpeaking } from '@/lib/speech'

// Play/Stop for reading text aloud with the browser's own voice. Hidden when speechSynthesis is unavailable.
export default function SpeakButton({ text, label = 'Read it to me', variant = 'secondary' }: { text: string; label?: string; variant?: 'secondary' | 'quiet' }) {
  const [supported, setSupported] = useState(false)
  const [playing, setPlaying] = useState(false)
  const playingRef = useRef(false)

  useEffect(() => {
    setSupported(speechSupported())
    return () => {
      // Stop only if this button started it.
      if (playingRef.current) stopSpeaking()
    }
  }, [])

  if (!supported || !text.trim()) return null

  const toggle = () => {
    if (playing) {
      stopSpeaking()
      setPlaying(false)
      playingRef.current = false
      return
    }
    playingRef.current = true
    setPlaying(true)
    const ok = speak(text, () => {
      playingRef.current = false
      setPlaying(false)
    })
    if (!ok) {
      playingRef.current = false
      setPlaying(false)
    }
  }

  const cls =
    variant === 'quiet'
      ? 'text-agent hover:bg-agent-soft'
      : 'border border-line bg-card text-ink shadow-sm hover:bg-card-2'

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={playing}
      aria-label={playing ? `Stop reading: ${label}` : label}
      className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 font-nav text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent ${cls}`}
    >
      {playing ? <Square aria-hidden="true" className="size-3.5 fill-current" /> : <Volume2 aria-hidden="true" className="size-3.5" />}
      {playing ? 'Stop' : label}
    </button>
  )
}
