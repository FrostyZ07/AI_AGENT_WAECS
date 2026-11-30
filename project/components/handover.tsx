'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { animate, AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { parseAuditTime, summarizeSince } from '@/lib/narrate'
import { useFocusTrap } from '@/lib/use-focus-trap'
import type { AuditEntry } from '@/lib/types'

const SEEN = 'ea:handover'
const LAST_VISIT = 'ea:lastVisit'
const DAY = 86_400_000

function CountUp({ to, delay, reduce }: { to: number; delay: number; reduce: boolean | null }) {
  const [n, setN] = useState(reduce ? to : 0)
  useEffect(() => {
    if (reduce) {
      setN(to)
      return
    }
    const c = animate(0, to, { duration: Math.min(1.1, 0.4 + to * 0.03), delay, ease: 'easeOut', onUpdate: (v) => setN(Math.round(v)) })
    return () => c.stop()
  }, [to, delay, reduce])
  return <>{n}</>
}

type Tile = { label: string; n: number }

// A once-a-day ritual: I walk in with the folder. Every number comes from the audit log since you were last here.
export default function Handover({
  entries,
  pendingCount,
  briefLine,
  today,
  coveredFromAt,
}: {
  entries: AuditEntry[] // already trimmed to what summarizeSince reads
  pendingCount: number
  briefLine: string | null // first line of today's briefing, if one was written today
  today: string // YYYY-MM-DD in the principal's timezone
  coveredFromAt: string | null
}) {
  const reduce = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const decided = useRef<boolean | null>(null)
  const [open, setOpen] = useState(false)
  const [info, setInfo] = useState<{ tiles: Tile[]; greeting: string; since: string } | null>(null)

  // First visit of the day only. If storage is unavailable we cannot know, so we stay out of the way.
  useEffect(() => {
    if (decided.current === null) {
      try {
        const seen = localStorage.getItem(SEEN)
        decided.current = seen !== today
        if (decided.current) localStorage.setItem(SEEN, today)
      } catch {
        decided.current = false
      }
    }
    if (!decided.current) return

    const now = Date.now()
    let last: number | null = null
    try {
      const v = Number(localStorage.getItem(LAST_VISIT))
      if (Number.isFinite(v) && v > 0 && v <= now) last = v
    } catch {}
    let sinceMs = last ?? now - DAY
    const covered = coveredFromAt ? parseAuditTime(coveredFromAt) : 0
    if (covered > sinceMs) sinceMs = covered // the log doesn't reach further back: count only what it covers
    const s = summarizeSince(entries, sinceMs)
    const h = new Date(now).getHours()
    setInfo({
      greeting: h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.',
      since: last ? 'While you were away' : 'In the last day',
      tiles: [
        { label: 'emails read', n: s.emailsRead },
        { label: 'replies drafted', n: s.repliesDrafted },
        { label: 'meetings prepared', n: s.meetingsPrepared },
        { label: 'newsletters set aside', n: s.setAside },
        { label: 'held for you', n: s.held },
      ].filter((t) => t.n > 0),
    })
    setOpen(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useFocusTrap(root, open)

  const close = () => setOpen(false)
  useEffect(() => {
    if (!open) return
    root.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const quiet = !!info && info.tiles.length === 0
  const t = (d: number) => (reduce ? 0 : d)
  const rise = reduce ? { initial: { opacity: 0 }, animate: { opacity: 1 } } : { initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 } }
  const tilesStart = 1.7
  const tilesEnd = tilesStart + (info?.tiles.length ?? 0) * 0.5
  const sigAt = quiet ? 1.9 : tilesEnd + 0.3
  const briefAt = sigAt + 0.7
  const btnAt = (briefLine ? briefAt : sigAt) + 0.8

  return (
    <AnimatePresence>
      {open && info && (
        <motion.div
          ref={root}
          role="dialog"
          aria-modal="true"
          aria-labelledby="handover-greeting"
          tabIndex={-1}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.5 }}
          className="fixed inset-0 z-[70] overflow-y-auto bg-paper outline-none"
        >
          <button
            type="button"
            onClick={close}
            className="absolute top-4 right-4 inline-flex min-h-10 items-center gap-2 rounded-lg px-3 font-nav text-[14px] text-ink-soft hover:bg-card-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent sm:top-6 sm:right-6"
          >
            Skip <kbd className="hidden rounded border border-line-strong bg-card px-1.5 font-mono text-[11px] sm:inline">Esc</kbd>
          </button>

          <div className="mx-auto flex min-h-full max-w-2xl flex-col justify-center px-6 py-20 sm:py-24">
            <motion.h1 id="handover-greeting" {...rise} transition={{ duration: t(0.8), ease: [0.22, 1, 0.36, 1] }} className="font-heading text-[52px] leading-[1.02] font-medium tracking-tight sm:text-[84px]">
              {info.greeting}
            </motion.h1>

            <motion.p {...rise} transition={{ duration: t(0.6), delay: t(0.9) }} className="mt-5 font-reading text-[24px] leading-snug text-ink-soft sm:text-[30px]">
              {quiet ? (pendingCount > 0 ? 'Nothing new came in since you left.' : 'Quiet night. Nothing needed you.') : `${info.since}, I…`}
            </motion.p>

            {!quiet && (
              <ul className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {info.tiles.map((tile, i) => (
                  <motion.li
                    key={tile.label}
                    initial={reduce ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.94 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: t(0.5), delay: t(tilesStart + i * 0.5), ease: [0.22, 1, 0.36, 1] }}
                    className={`rounded-xl border border-line bg-card px-4 py-3.5 shadow-sm ${tile.label === 'held for you' ? 'border-l-[3px] border-l-you' : ''}`}
                  >
                    <span className="block font-heading text-[40px] leading-none font-medium tabular-nums text-agent">
                      <CountUp to={tile.n} delay={tilesStart + i * 0.5} reduce={reduce} />
                    </span>
                    <span className="mt-1.5 block font-reading text-[17px] leading-tight text-ink-soft">{tile.label}</span>
                  </motion.li>
                ))}
              </ul>
            )}

            <motion.p {...rise} transition={{ duration: t(0.6), delay: t(sigAt) }} className="mt-9 font-heading text-[28px] leading-tight font-medium tracking-tight sm:text-[34px]">
              {pendingCount > 0 ? (
                <>
                  <span className="text-you">{pendingCount}</span> {pendingCount === 1 ? 'thing needs' : 'things need'} your signature.
                </>
              ) : (
                'Nothing needs your signature.'
              )}
            </motion.p>

            {briefLine && (
              <motion.p {...rise} transition={{ duration: t(0.6), delay: t(briefAt) }} className="mt-4 max-w-[52ch] border-l-2 border-agent/40 pl-4 font-reading text-[19px] leading-snug text-ink-soft sm:text-[21px]">
                <span className="mb-0.5 block font-mono text-[11px] font-medium tracking-[0.14em] text-agent uppercase">Today&apos;s briefing</span>
                {briefLine}
              </motion.p>
            )}

            <motion.div {...rise} transition={{ duration: t(0.6), delay: t(btnAt) }} className="mt-10 flex flex-wrap items-center gap-3">
              {pendingCount > 0 && (
                <Link
                  href="/decide?session=1"
                  className="inline-flex min-h-12 items-center rounded-xl bg-agent px-6 font-nav text-[16px] font-medium text-white shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
                >
                  Let&apos;s go through them
                </Link>
              )}
              <button
                type="button"
                onClick={close}
                className="inline-flex min-h-12 items-center rounded-xl border border-line bg-card px-6 font-nav text-[16px] font-medium text-ink shadow-sm transition hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
              >
                Take me to my desk
              </button>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
