'use client'

import { useEffect, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { Panel } from '@/components/dashboard'
import { listVoices, loadVoicePrefs, onVoicesChanged, saveVoicePrefs, speak, speechSupported, stopSpeaking } from '@/lib/speech'

const field =
  'w-full rounded-lg border border-line-strong bg-paper px-3 py-2 text-[14px] text-ink outline-none transition focus:border-agent focus:ring-2 focus:ring-agent/20'

// "My voice": which browser voice reads to you, and how fast. Saved in this browser only.
export default function MyVoice() {
  const [supported, setSupported] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [voiceURI, setVoiceURI] = useState<string>('')
  const [rate, setRate] = useState(1)

  useEffect(() => {
    if (!speechSupported()) return
    setSupported(true)
    const p = loadVoicePrefs()
    setVoiceURI(p.voiceURI ?? '')
    setRate(p.rate)
    const refresh = () => setVoices(listVoices())
    refresh()
    const off = onVoicesChanged(refresh)
    return () => {
      off()
      stopSpeaking()
    }
  }, [])

  if (!supported) return null

  const save = (v: string, r: number) => saveVoicePrefs({ voiceURI: v || null, rate: r })

  return (
    <Panel aria-labelledby="voice-heading">
      <div className="flex items-center gap-2.5">
        <Volume2 aria-hidden="true" className="size-4 text-agent" strokeWidth={1.8} />
        <h2 id="voice-heading" className="font-heading text-[22px] font-medium tracking-tight">
          My voice
        </h2>
      </div>
      <p className="mt-2 font-reading text-[17px] leading-snug text-ink-soft">
        When I read your briefing or what needs you aloud, I use this voice. It is your browser&apos;s own, and this choice stays on this device.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="block space-y-1.5 text-[13px] font-medium text-ink">
          Voice
          <select
            value={voiceURI}
            onChange={(e) => {
              setVoiceURI(e.target.value)
              save(e.target.value, rate)
            }}
            className={field}
          >
            <option value="">Browser default</option>
            {voices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </label>
        <label className="block space-y-1.5 text-[13px] font-medium text-ink">
          Speed <span className="font-normal tabular-nums text-ink-soft">{rate.toFixed(2)}×</span>
          <input
            type="range"
            min={0.6}
            max={1.5}
            step={0.05}
            value={rate}
            onChange={(e) => {
              const r = Number(e.target.value)
              setRate(r)
              save(voiceURI, r)
            }}
            className="block h-9 w-full accent-[var(--agent)]"
          />
        </label>
      </div>
      <button
        type="button"
        onClick={() => speak("Good morning. This is how I sound when I read to you. I'll keep it short.")}
        className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-line bg-card px-3 font-nav text-[13px] font-medium text-ink shadow-sm transition hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
      >
        <Volume2 aria-hidden="true" className="size-3.5" />
        Test
      </button>
    </Panel>
  )
}
