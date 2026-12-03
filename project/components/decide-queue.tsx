'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useRouter } from 'next/navigation'
import { Play } from 'lucide-react'
import { ArrivalGlow, useArrivals } from '@/components/arrival'
import DecisionCard from '@/components/decision-card'
import RedraftStub from '@/components/redraft-stub'
import SigningSession from '@/components/signing-session'
import { EASE } from '@/lib/motion'
import { threadItems, type Threads } from '@/lib/thread'
import type { Approval } from '@/lib/types'

function Label({ children, count }: { children: React.ReactNode; count: number }) {
  return (
    <div className="mb-3 mt-9 flex items-baseline justify-between border-b border-line pb-2 first:mt-0">
      <h2 className="font-mono text-[12px] font-medium uppercase tracking-[0.16em] text-ink-soft">{children}</h2>
      <span className="font-mono text-[12px] tabular-nums text-ink-faint">{count}</span>
    </div>
  )
}

const kbd = 'rounded border border-line-strong bg-card px-1.5 font-mono'

// The Decide queue: "Needs you", "Sending now", "Decided recently". J/K move between pending cards, A approves the focused one.
export default function DecideQueue({
  pending,
  sending,
  decided,
  account,
  why,
  decidedAt,
  session = false,
  threads,
  followUp,
  nextAt,
  busy,
}: {
  pending: Approval[]
  sending: Approval[]
  decided: Approval[]
  account: string | null
  why: Record<string, string>
  decidedAt: Record<string, string>
  session?: boolean // /decide?session=1 opens the signing session straight away
  threads: Pick<Threads, 'lineage' | 'redrafting' | 'order' | 'threadKey'>
  followUp: Record<string, string>
  nextAt: string | null
  busy: boolean
}) {
  const isNew = useArrivals(pending.map((a) => a.id))
  const items = threadItems(pending, threads)
  const router = useRouter()
  const [sessionOpen, setSessionOpen] = useState(session)
  useEffect(() => {
    if (session) setSessionOpen(true)
  }, [session])
  const exitSession = useCallback(() => {
    setSessionOpen(false)
    if (session) router.replace('/decide')
  }, [session, router])
  const reduce = useReducedMotion()
  const [focusId, setFocusId] = useState<string | null>(null)
  const wrappers = useRef(new Map<string, HTMLElement>())

  const move = useCallback(
    (dir: 1 | -1) => {
      if (pending.length === 0) return
      const i = focusId ? pending.findIndex((p) => p.id === focusId) : -1
      const next = i < 0 ? (dir === 1 ? 0 : pending.length - 1) : Math.min(Math.max(i + dir, 0), pending.length - 1)
      const id = pending[next].id
      setFocusId(id)
      wrappers.current.get(id)?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    },
    [pending, focusId, reduce],
  )

  // /decide#a-<id> (the "Review" toast, a notification): bring that card into view and focus it. A hash change
  // also fires when you are already on this page, which a plain link to /decide would not do.
  useEffect(() => {
    const go = () => {
      const id = window.location.hash.match(/^#a-(.+)$/)?.[1]
      if (!id) return
      const el = wrappers.current.get(decodeURIComponent(id))
      if (!el) return
      setFocusId(decodeURIComponent(id))
      el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    }
    const t = window.setTimeout(go, 50) // after the cards have mounted
    window.addEventListener('hashchange', go)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('hashchange', go)
    }
  }, [reduce, pending.length])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sessionOpen) return // the signing session owns the keys
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const k = e.key.toLowerCase()
      if (k === 'j') move(1)
      else if (k === 'k') move(-1)
      else if (k === 'escape') setFocusId(null)
      else if (k === 'a' && focusId) {
        wrappers.current.get(focusId)?.querySelector('[data-decision]')?.dispatchEvent(new CustomEvent('decision:approve'))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [move, focusId, sessionOpen])

  return (
    <div>
      {sessionOpen && <SigningSession pending={pending} account={account} why={why} lineage={threads.lineage} onExit={exitSession} />}

      {items.length > 0 && !sessionOpen && (
        <section aria-label="Needs you">
          <Label count={pending.length}>Needs you</Label>
          <div className={`mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 ${pending.length === 0 ? 'hidden' : ''}`}>
            <p className="hidden text-[12px] text-ink-faint md:block">
              <kbd className={kbd}>J</kbd> <kbd className={kbd}>K</kbd> to move between them, <kbd className={kbd}>A</kbd> to approve the one in focus.
            </p>
            <button
              type="button"
              onClick={() => setSessionOpen(true)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-agent px-4 font-nav text-[14px] font-medium text-white shadow-sm transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
            >
              <Play aria-hidden="true" className="size-3.5 fill-current" />
              Go through them with me
            </button>
          </div>
          <div className="space-y-4">
            <AnimatePresence initial={false}>
              {items.map((it, i) => {
                if (it.kind === 'stub') {
                  const r = it.r
                  return (
                    <motion.div key={it.key} layout={!reduce} exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }} transition={{ duration: reduce ? 0 : 0.35, ease: EASE }}>
                      <RedraftStub approvalId={r.approvalId} requestId={r.requestId} type={r.type} who={r.who} note={r.note} state={r.state} nextAt={nextAt} busy={busy} />
                    </motion.div>
                  )
                }
                const a = it.a
                return (
                  <motion.div
                    key={it.key}
                    layout={!reduce}
                    initial={reduce ? false : { opacity: 0, y: 14 }}
                    animate={{ opacity: 1, y: 0, transition: { delay: reduce ? 0 : Math.min(i, 5) * 0.06 } }}
                    exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
                    ref={(el: HTMLDivElement | null) => {
                      if (el) wrappers.current.set(a.id, el)
                      else wrappers.current.delete(a.id)
                    }}
                    onFocusCapture={() => setFocusId(a.id)}
                    id={`a-${a.id}`}
                    className={`relative scroll-mt-24 rounded-2xl transition-shadow ${focusId === a.id ? 'ring-2 ring-agent ring-offset-4 ring-offset-paper' : ''}`}
                  >
                    <ArrivalGlow show={isNew(a.id)} />
                    <div className="relative">
                      <DecisionCard a={a} account={account} why={why[a.id]} lineage={threads.lineage[a.id]} nextAt={nextAt} />
                    </div>
                  </motion.div>
                )
              })}
            </AnimatePresence>
          </div>
        </section>
      )}

      {sending.length > 0 && (
        <section aria-label="Sending now">
          <Label count={sending.length}>Sending now</Label>
          <div className="space-y-4">
            {sending.map((a) => (
              <DecisionCard key={a.id} a={a} account={account} why={why[a.id]} />
            ))}
          </div>
        </section>
      )}

      {decided.length > 0 && (
        <section aria-label="Decided recently">
          <Label count={decided.length}>Decided recently</Label>
          <div className="space-y-2">
            {decided.map((a) => (
              <DecisionCard key={a.id} a={a} account={account} decidedAt={decidedAt[a.id]} followUp={followUp[a.id]} compact />
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
