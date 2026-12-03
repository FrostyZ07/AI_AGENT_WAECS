'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useDragControls, useReducedMotion, type PanInfo } from 'motion/react'
import { ArrowLeft, GripHorizontal, X } from 'lucide-react'
import DecisionCard from '@/components/decision-card'
import { useFocusTrap } from '@/lib/use-focus-trap'
import type { Lineage } from '@/lib/thread'
import type { Approval } from '@/lib/types'

type Outcome = 'approved' | 'rejected' | 'skipped'

const kbd = 'rounded border border-line-strong bg-card px-1.5 font-mono text-[11px] text-ink-soft'

const flyVariants = {
  enter: { opacity: 1, x: 0, y: 0, rotate: 0, scale: 1 },
  exit: (dir: number) => ({ opacity: 0, x: dir * 720, rotate: dir * 9, scale: 0.96, transition: { duration: 0.45, ease: [0.4, 0, 0.9, 0.5] as const } }),
}

const BURST = Array.from({ length: 16 }, (_, i) => {
  const a = (i / 16) * Math.PI * 2
  const r = 90 + (i % 3) * 28
  return { x: Math.cos(a) * r, y: Math.sin(a) * r, c: i % 3 === 0 ? 'bg-you' : 'bg-agent', s: 6 + (i % 2) * 3 }
})

function Clear({ remaining, skipped, again, onExit }: { remaining: number; skipped: number; again: () => void; onExit: () => void }) {
  const reduce = useReducedMotion()
  const clear = remaining === 0
  return (
    <motion.div
      key="end"
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto flex max-w-lg flex-col items-center py-16 text-center sm:py-24"
    >
      <div className="relative grid size-24 place-items-center">
        {!reduce &&
          clear &&
          BURST.map((b, i) => (
            <motion.span
              key={i}
              aria-hidden="true"
              className={`absolute rounded-full ${b.c}`}
              style={{ width: b.s, height: b.s }}
              initial={{ x: 0, y: 0, opacity: 0, scale: 0.4 }}
              animate={{ x: b.x, y: b.y, opacity: [0, 1, 0], scale: 1 }}
              transition={{ duration: 1.3, delay: 0.25 + (i % 4) * 0.04, ease: 'easeOut' }}
            />
          ))}
        <motion.span
          className={`grid size-20 place-items-center rounded-full ${clear ? 'bg-ok-soft text-ok' : 'bg-you-soft text-you'}`}
          initial={reduce ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 18 }}
        >
          <svg viewBox="0 0 24 24" className="size-10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, delay: 0.25 }} />
          </svg>
        </motion.span>
      </div>
      <h2 className="mt-6 font-heading text-[34px] font-medium leading-tight tracking-tight sm:text-[44px]">
        {clear ? 'Desk is clear.' : 'That’s the lot for now.'}
      </h2>
      <p className="mt-2 font-reading text-[22px] leading-snug text-ink-soft">
        {clear
          ? "I'll keep watching."
          : `I'm still holding ${remaining} ${remaining === 1 ? 'thing' : 'things'} for you${skipped > 0 ? `, the ones you skipped included` : ''}.`}
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {!clear && (
          <button type="button" onClick={again} className="inline-flex min-h-11 items-center rounded-lg bg-agent px-5 font-nav text-[15px] font-medium text-white shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent focus-visible:ring-offset-2 focus-visible:ring-offset-paper">
            Go through them again
          </button>
        )}
        <button
          type="button"
          onClick={onExit}
          autoFocus
          className="inline-flex min-h-11 items-center rounded-lg border border-line bg-card px-5 font-nav text-[15px] font-medium text-ink shadow-sm transition hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
        >
          Back to my desk
        </button>
      </div>
    </motion.div>
  )
}

// One pending decision at a time, centred and large. Every decision still goes through the card's own
// approve / not-this buttons (decideApprovalAction); the keys below just press them for you.
export default function SigningSession({
  pending,
  account,
  why,
  lineage = {},
  onExit,
}: {
  pending: Approval[] // live pending list; the session snapshots it when it starts
  account: string | null
  why: Record<string, string>
  lineage?: Record<string, Lineage>
  onExit: () => void
}) {
  const reduce = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const cardWrap = useRef<HTMLDivElement>(null)
  const controls = useDragControls()
  useFocusTrap(root, true)

  const [queue, setQueue] = useState<Approval[]>(pending)
  const [idx, setIdx] = useState(0)
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({})
  const [dir, setDir] = useState(1)
  const busyRef = useRef(false) // true while a decided card is showing its receipt, before it flies off

  const livePending = new Set(pending.map((p) => p.id))
  const total = queue.length
  const current = idx < total ? queue[idx] : null
  const remaining = pending.filter((p) => outcomes[p.id] !== 'approved' && outcomes[p.id] !== 'rejected').length
  const skipped = Object.values(outcomes).filter((o) => o === 'skipped').length

  const advance = useCallback((id: string, outcome: Outcome, direction: number) => {
    setOutcomes((o) => ({ ...o, [id]: outcome }))
    setDir(direction)
    setIdx((i) => i + 1)
    busyRef.current = false
  }, [])

  // A card that was decided elsewhere (or sent already) while we were looking: step past it.
  useEffect(() => {
    if (current && !livePending.has(current.id) && !busyRef.current && !outcomes[current.id]) {
      advance(current.id, 'skipped', -1)
    }
  })

  const skip = useCallback(() => {
    if (!current || busyRef.current) return
    advance(current.id, 'skipped', -1)
  }, [current, advance])

  const decided = useCallback(
    (status: 'approved' | 'rejected') => {
      if (!current) return
      const id = current.id
      busyRef.current = true
      // Let the card's own receipt show for a moment, then send it off.
      window.setTimeout(() => advance(id, status, status === 'approved' ? 1 : -1), reduce ? 250 : 800)
    },
    [current, advance, reduce],
  )

  const press = useCallback((name: 'approve' | 'reject' | 'edit') => {
    cardWrap.current?.querySelector('[data-decision]')?.dispatchEvent(new CustomEvent(`decision:${name}`))
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const k = e.key.toLowerCase()
      if (k === 'escape') onExit()
      else if (!current || busyRef.current) return
      else if (k === 'a') press('approve')
      else if (k === 'r') press('reject')
      else if (k === 'e') press('edit')
      else if (k === 's' || k === 'arrowright') skip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [current, press, skip, onExit])

  const restart = () => {
    setQueue(pending.filter((p) => outcomes[p.id] !== 'approved' && outcomes[p.id] !== 'rejected'))
    setIdx(0)
    setOutcomes({})
    busyRef.current = false
  }

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -110 || info.velocity.x < -600) skip()
  }

  const progress = total === 0 ? 1 : Math.min(idx, total) / total
  const arrived = pending.filter((p) => !queue.some((q) => q.id === p.id)).length

  return (
    <div
      ref={root}
      role="dialog"
      aria-modal="true"
      aria-label="Signing session"
      tabIndex={-1}
      className="fixed inset-0 z-[60] overflow-y-auto overflow-x-hidden overscroll-contain bg-paper outline-none"
    >
      <div className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 font-nav text-[14px] font-medium text-ink-soft hover:bg-card-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
          >
            <X aria-hidden="true" className="size-4" />
            Exit<span className="hidden sm:inline"> <kbd className={kbd}>Esc</kbd></span>
          </button>
          <div className="min-w-0 flex-1">
            <div className="h-1.5 overflow-hidden rounded-full bg-card-2" role="progressbar" aria-label="Signing progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.min(idx, total)}>
              <motion.div className="h-full rounded-full bg-agent" initial={false} animate={{ width: `${progress * 100}%` }} transition={{ duration: reduce ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }} />
            </div>
          </div>
          <p aria-live="polite" className="shrink-0 font-mono text-[12px] tabular-nums text-ink-soft">
            {current ? `${idx + 1} of ${total}` : `${total} of ${total}`}
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 pt-6 pb-24 sm:px-6 sm:pt-10">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          {current ? (
            <motion.div
              key={current.id}
              custom={dir}
              variants={flyVariants}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 36, scale: 0.97 }}
              animate="enter"
              exit={reduce ? { opacity: 0 } : 'exit'}
              transition={{ duration: reduce ? 0 : 0.4, ease: [0.22, 1, 0.36, 1] }}
              drag={reduce ? false : 'x'}
              dragListener={false}
              dragControls={controls}
              dragSnapToOrigin
              dragElastic={0.5}
              onDragEnd={onDragEnd}
            >
              <div className="mb-3 flex items-center justify-between gap-3 text-[12px] text-ink-faint">
                <button
                  type="button"
                  onPointerDown={(e) => controls.start(e)}
                  aria-hidden="true"
                  tabIndex={-1}
                  className="inline-flex min-h-9 touch-none items-center gap-1.5 rounded-md px-2 sm:hidden"
                >
                  <GripHorizontal className="size-4" />
                  <ArrowLeft className="size-3.5" /> swipe to skip
                </button>
                <p className="hidden sm:block">
                  <kbd className={kbd}>A</kbd> approve · <kbd className={kbd}>E</kbd> edit · <kbd className={kbd}>R</kbd> not this · <kbd className={kbd}>S</kbd> or <kbd className={kbd}>→</kbd> skip
                </p>
                <button
                  type="button"
                  onClick={skip}
                  className="ml-auto inline-flex min-h-9 items-center rounded-md px-2.5 text-[13px] font-medium text-ink-soft hover:bg-card-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
                >
                  Skip for now
                </button>
              </div>
              <div ref={cardWrap}>
                <DecisionCard a={current} account={account} why={why[current.id]} lineage={lineage[current.id]} onDecided={decided} />
              </div>
              {arrived > 0 && (
                <p className="mt-4 text-center text-[13px] text-ink-soft">
                  {arrived} more came in while we were working. I&apos;ll show you after these.
                </p>
              )}
            </motion.div>
          ) : (
            <Clear remaining={remaining} skipped={skipped} again={restart} onExit={onExit} />
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
