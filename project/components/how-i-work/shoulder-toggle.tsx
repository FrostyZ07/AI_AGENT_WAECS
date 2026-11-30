'use client'

import { useEffect, useState } from 'react'
import { BellRing } from 'lucide-react'
import { Panel } from '@/components/dashboard'
import { NOTIFY_KEY } from '@/components/shoulder-tap'

// "Tap me on the shoulder": opt in to browser notifications when something new needs you.
// Permission is requested only when you press the switch.
export default function ShoulderToggle() {
  const [supported, setSupported] = useState(false)
  const [on, setOn] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    setSupported(true)
    try {
      setOn(localStorage.getItem(NOTIFY_KEY) === '1' && Notification.permission === 'granted')
    } catch {}
  }, [])

  if (!supported) return null

  const toggle = async () => {
    setNote(null)
    if (on) {
      try {
        localStorage.removeItem(NOTIFY_KEY)
      } catch {}
      setOn(false)
      return
    }
    let perm = Notification.permission
    if (perm === 'default') perm = await Notification.requestPermission()
    if (perm !== 'granted') {
      setNote("Your browser is blocking notifications for this site. Allow them in the site settings, then try again.")
      return
    }
    try {
      localStorage.setItem(NOTIFY_KEY, '1')
    } catch {
      setNote("I couldn't save this choice in your browser.")
      return
    }
    setOn(true)
  }

  return (
    <Panel aria-labelledby="shoulder-heading">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <BellRing aria-hidden="true" className="size-4 text-you" strokeWidth={1.8} />
            <h2 id="shoulder-heading" className="font-heading text-[22px] font-medium tracking-tight">
              Tap me on the shoulder
            </h2>
          </div>
          <p className="mt-2 font-reading text-[17px] leading-snug text-ink-soft">
            When something new needs your word, I&apos;ll send a browser notification while this tab is open in the background. The tab title and icon always show how many are waiting.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="Tap me on the shoulder"
          onClick={toggle}
          className={`relative mt-1 h-7 w-12 shrink-0 rounded-full border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent focus-visible:ring-offset-2 focus-visible:ring-offset-paper ${on ? 'border-agent bg-agent' : 'border-line-strong bg-card-2'}`}
        >
          <span className={`absolute top-0.5 left-0.5 size-5.5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${on ? 'translate-x-5' : ''}`} />
        </button>
      </div>
      {note && (
        <p role="alert" className="mt-3 text-[13px] text-danger">
          {note}
        </p>
      )}
    </Panel>
  )
}
