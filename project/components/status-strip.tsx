'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Clock3, RefreshCw, Search } from 'lucide-react'
import { startCheck, useChecking } from '@/lib/check-inbox'
import { deriveMood, parseAuditTime, relativeTime } from '@/lib/narrate'
import type { Mood, Status } from '@/lib/types'

// Status timestamps are ISO (with offset) or "YYYY-MM-DD HH:MM:SS" in the principal's timezone.
const stampMs = (s: string) => (/^\d{4}-\d{2}-\d{2} \d{2}:/.test(s) ? parseAuditTime(s) : Date.parse(s) || 0)
// Show the clock exactly as written (principal's time) so server and browser render the same text.
const clock = (s: string | null) => s?.match(/[T ](\d{2}:\d{2})/)?.[1] ?? null

const dotColor: Record<Mood, string> = {
  idle: 'text-agent',
  'caught-up': 'text-ok',
  working: 'text-agent',
  'needs-you': 'text-you',
  degraded: 'text-warn',
  offline: 'text-ink-faint',
}

const BUSY = /409|busy|already/i

// The thin second row while I'm working: the newest things I've touched in this run, one at a time.
function DeskTicker({ lines }: { lines: string[] }) {
  const reduce = useReducedMotion()
  const [i, setI] = useState(0)
  const n = lines.length
  useEffect(() => {
    if (n < 2) return
    const id = window.setInterval(() => setI((x) => (x + 1) % n), 3_200)
    return () => window.clearInterval(id)
  }, [n])
  const text = n === 0 ? 'Opening your inbox…' : lines[i % n]
  return (
    <div className="animate-shimmer border-t border-line/70 px-4 py-1.5 sm:px-7 md:px-10 lg:px-12">
      <div className="relative h-5 overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={text}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: reduce ? 0 : 0.3 }}
            className="absolute inset-0 truncate font-reading text-[14px] leading-5 text-ink-soft"
          >
            {text}
          </motion.p>
        </AnimatePresence>
      </div>
    </div>
  )
}

export default function StatusStrip({
  status,
  pendingCount,
  offline,
  serverNow,
  ticker = [],
  nextRewrite = null,
}: {
  status: Status | null
  pendingCount: number
  offline: boolean
  serverNow: number
  ticker?: string[] // narrated lines from the current run, newest first
  nextRewrite?: string | null // "Priya's reply" when a redraft waits for my next check
}) {
  const router = useRouter()
  const [now, setNow] = useState(serverNow)
  const checking = useChecking()
  const [hint, setHint] = useState('Ctrl K')
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null)

  useEffect(() => {
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 30_000)
    if (/Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent)) setHint('⌘K')
    return () => window.clearInterval(id)
  }, [])
  useEffect(() => {
    if (!note) return
    const id = window.setTimeout(() => setNote(null), 6_000)
    return () => window.clearTimeout(id)
  }, [note])

  const mood = deriveMood(status, pendingCount, offline)
  const working = mood === 'working' || checking

  const checkNow = async () => {
    const res = await startCheck(() => router.refresh())
    if (res.busy) setNote({ text: "I'm already on it", error: false })
    else if (res.error) setNote({ text: BUSY.test(res.error) ? "I'm already on it" : res.error, error: !BUSY.test(res.error) })
    else setNote(null)
  }

  const last = status?.lastPollAt ? stampMs(status.lastPollAt) : 0
  const next = clock(status?.nextPollAt ?? null)
  const watching = [
    'Watching your inbox',
    status ? `I check every ${status.pollMinutes} min` : null,
    last ? `last checked ${relativeTime(last, now)}` : null,
    next ? (nextRewrite ? `next ${next}, when I'll rewrite ${nextRewrite}` : `next ${next}`) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  let text: React.ReactNode
  switch (checking && mood !== 'offline' && mood !== 'degraded' ? 'working' : mood) {
    case 'offline':
      text = "I can't reach my desk right now."
      break
    case 'degraded':
      text =
        status?.degraded?.kind === 'quota'
          ? "I've hit my AI limit. I'll retry shortly. Your queue is safe."
          : "Something went wrong on my last run — I'll try again."
      break
    case 'working':
      text = 'Working through your inbox now…'
      break
    case 'needs-you':
      text = (
        <Link href="/decide" className="font-medium text-you underline-offset-4 hover:underline">
          {pendingCount} {pendingCount === 1 ? 'thing needs' : 'things need'} you
        </Link>
      )
      break
    default:
      text = watching
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`sticky top-0 z-10 border-b border-line bg-paper/90 backdrop-blur ${working ? 'animate-shimmer' : ''}`}
    >
      <div className="flex items-center gap-3 px-4 py-2.5 sm:px-7 md:px-10 lg:px-12">
        <span className={`inline-grid size-2.5 shrink-0 place-items-center ${dotColor[working ? 'working' : mood]}`}>
          <span className={`size-2.5 rounded-full bg-current ${mood === 'offline' ? '' : 'animate-breathe'}`} />
        </span>
        <p className="min-w-0 flex-1 truncate text-[13px] text-ink-soft">{text}</p>
        {note && (
          <span role="alert" className={`hidden max-w-[16rem] truncate text-[12px] sm:inline ${note.error ? 'text-danger' : 'text-ink-soft'}`}>
            {note.text}
          </span>
        )}
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('ea:open-ask'))}
          aria-label="Ask me"
          aria-keyshortcuts="Control+K Meta+K"
          className="inline-flex min-h-8 shrink-0 items-center gap-2 rounded-lg border border-line bg-card px-2.5 font-nav text-[13px] text-ink-soft shadow-sm transition hover:bg-card-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent sm:min-w-40 sm:px-3"
        >
          <Search aria-hidden="true" className="size-3.5" />
          <span className="hidden flex-1 text-left sm:inline">Ask me…</span>
          <kbd className="hidden rounded border border-line-strong bg-paper px-1.5 font-mono text-[11px] text-ink-faint sm:inline">{hint}</kbd>
        </button>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event('ea:open-timeline'))}
          data-timeline-button
          aria-label="Open my timeline"
          className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-card px-2.5 font-nav text-[13px] text-ink-soft shadow-sm transition hover:bg-card-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent xl:hidden"
        >
          <Clock3 aria-hidden="true" className="size-3.5" />
          <span className="hidden sm:inline">Timeline</span>
        </button>
        <button
          type="button"
          onClick={checkNow}
          disabled={checking || offline}
          className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg border border-line bg-card px-3 font-nav text-[13px] font-medium text-ink shadow-sm transition hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent disabled:cursor-wait disabled:opacity-60"
        >
          <RefreshCw aria-hidden="true" className={`size-3.5 ${checking ? 'animate-spin motion-reduce:animate-none' : ''}`} />
          {checking ? 'Checking…' : 'Check now'}
        </button>
      </div>
      {status?.busy && !offline && <DeskTicker lines={ticker} />}
    </div>
  )
}
