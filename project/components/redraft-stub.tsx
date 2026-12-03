'use client'

import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { PenLine } from 'lucide-react'
import { useChecking } from '@/lib/check-inbox'
import { useMotion } from '@/lib/motion'
import type { RedraftState } from '@/lib/thread'
import { useThreadHover } from '@/components/thread-context'

// The slim row that holds a draft's place between "Not this, redraft" and the new version arriving.
const DISMISSED = 'ea:redraft-dismissed'

export default function RedraftStub({
  approvalId,
  requestId,
  type,
  who,
  note,
  state,
  nextAt,
  busy = false,
}: {
  approvalId?: string // the turned-down draft; lets you dismiss a finished "no new version" row
  requestId?: string | null
  type: 'reply' | 'meeting'
  who: string
  note: string
  state: RedraftState
  nextAt?: string | null // "10:40": my next scheduled check
  busy?: boolean // an inbox run is in progress on the server
}) {
  const { t, reduce } = useMotion()
  const checking = useChecking()
  const hover = useThreadHover(requestId)
  const live = state === 'queued' && (checking || busy)
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    if (!approvalId || state !== 'stalled') return
    try {
      setHidden((JSON.parse(localStorage.getItem(DISMISSED) ?? '[]') as string[]).includes(approvalId))
    } catch {}
  }, [approvalId, state])
  const dismiss = () => {
    setHidden(true)
    try {
      const ids = JSON.parse(localStorage.getItem(DISMISSED) ?? '[]') as string[]
      localStorage.setItem(DISMISSED, JSON.stringify([...ids, approvalId].slice(-50)))
    } catch {}
  }
  const what = type === 'meeting' ? `the meeting with ${who}` : `my reply to ${who}`
  const later = nextAt ? `around ${nextAt}` : 'on my next check'

  let headline: string
  let sub: string
  switch (state) {
    case 'quota':
      headline = `I hit my AI limit while rewriting ${what}`
      sub = `I'll try again ${later}. Your note is kept.`
      break
    case 'error':
      headline = `Something went wrong while rewriting ${what}`
      sub = `I'll try again ${later}.`
      break
    case 'stalled':
      headline = `I read ${who}'s email again with your note and didn't write a new version`
      sub = 'Nothing was sent. If it still needs an answer, reply in Gmail.'
      break
    default:
      headline = live ? `Rewriting ${what}` : `I'll rewrite ${what} ${later}`
      sub = live ? 'Working on it now…' : 'Nothing is sent until you approve the new version.'
  }
  const tone = state === 'quota' || state === 'error' ? 'text-warn' : state === 'stalled' ? 'text-ink-faint' : 'text-agent'

  if (hidden) return null
  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={t}
      role="status"
      aria-live="polite"
      {...hover.props}
      className={`relative flex min-w-0 items-start gap-3 overflow-hidden rounded-xl border border-dashed border-line-strong bg-card/70 px-4 py-3 transition-colors duration-150 ${hover.active ? 'border-agent/50 bg-agent-soft/60' : ''} ${live && !reduce ? 'animate-shimmer' : ''}`}
    >
      <span className={`mt-1 inline-grid size-2.5 shrink-0 place-items-center ${tone}`}>
        <span className={`size-2.5 rounded-full bg-current ${state === 'stalled' ? '' : 'animate-breathe'}`} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-reading text-[16px] leading-snug text-ink wrap-anywhere">
          <span className="font-semibold">{headline}</span>
        </p>
        <p className="mt-0.5 flex items-start gap-1.5 text-[13px] leading-snug text-ink-soft wrap-anywhere">
          <PenLine aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-ink-faint" />
          <span>
            With your note: <span className="italic text-ink">&ldquo;{note}&rdquo;</span>
          </span>
        </p>
        <p className="mt-1 text-[12px] text-ink-faint">{sub}</p>
      </div>
      {state === 'stalled' && approvalId && (
        <button
          type="button"
          onClick={dismiss}
          className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-medium text-agent hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
        >
          Got it
        </button>
      )}
    </motion.div>
  )
}
