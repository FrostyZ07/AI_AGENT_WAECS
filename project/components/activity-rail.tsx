'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  Archive, BadgeCheck, BellRing, CalendarCheck, CalendarPlus, ChevronsLeft, ChevronsRight, CheckCheck, CircleHelp,
  FileText, Flag, Hourglass, Inbox, ListChecks, ListPlus, MailOpen, MailSearch, NotebookPen, Send, ShieldAlert, ShieldCheck,
  ShieldOff, Sparkles, TriangleAlert, Undo2, X, type LucideIcon,
} from 'lucide-react'
import type { ThreadMoved } from '@/components/decision-card'
import { useThreadHover } from '@/components/thread-context'
import { EASE, FLIGHT } from '@/lib/motion'
import { dayHeading, type Line } from '@/lib/narrate'
import type { Plan } from '@/lib/plans'
import { nowIn } from '@/lib/plans'
import { useFocusTrap } from '@/lib/use-focus-trap'

const icons: Record<string, LucideIcon> = {
  Archive, BadgeCheck, BellRing, CalendarCheck, CalendarPlus, CheckCheck, CircleHelp, FileText, Flag, Hourglass, Inbox,
  ListChecks, ListPlus, MailOpen, MailSearch, NotebookPen, Send, ShieldAlert, ShieldCheck, ShieldOff, Sparkles, TriangleAlert, Undo2,
}

const toneClass: Record<Line['tone'], string> = {
  agent: 'text-agent',
  you: 'text-you',
  ok: 'text-ok',
  warn: 'text-warn',
  danger: 'text-danger',
  quiet: 'text-ink-faint',
}

const KEY = 'activity-rail-collapsed'
const hhmm = (at: string) => at.match(/[T ](\d{2}:\d{2})/)?.[1] ?? ''
const day = (at: string) => at.slice(0, 10)

type Flight = { id: string; text: string; from: { x: number; y: number; w: number; h: number }; to: { x: number; y: number; w: number } }

function PastLine({ l, isNew, reduce }: { l: Line; isNew: boolean; reduce: boolean }) {
  const hover = useThreadHover(l.requestId)
  const Icon = icons[l.icon] ?? Sparkles
  const body = (
    <>
      <span className="w-10 shrink-0 pt-0.5 font-mono text-[11px] tabular-nums text-ink-faint">{hhmm(l.at)}</span>
      <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${toneClass[l.tone]}`} strokeWidth={1.8} />
      <span className={`min-w-0 text-[13px] leading-snug ${l.tone === 'quiet' ? 'text-ink-soft' : 'text-ink'}`}>{l.text}</span>
    </>
  )
  const rowClass = `relative -mx-2 flex gap-2.5 rounded-lg px-2 py-1.5 transition-colors duration-150 ${hover.active ? 'bg-agent-soft' : ''}`
  return (
    <>
      {isNew && !reduce && (
        <motion.span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 top-0 -mx-2 rounded-lg bg-agent-soft"
          initial={{ opacity: 1 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 2.4, ease: 'easeOut' }}
        />
      )}
      {l.href ? (
        <Link href={l.href} {...hover.props} className={`${rowClass} hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent`}>
          {body}
        </Link>
      ) : (
        <div {...hover.props} className={rowClass}>
          {body}
        </div>
      )}
    </>
  )
}

// My timeline: what I'm about to do, a "now" line, then what I've done. One continuous story of my work.
// today / yesterday are "YYYY-MM-DD" strings (computed on the server) so day headings render identically on both sides.
export default function ActivityRail({
  lines,
  plans,
  lastPoll,
  today,
  yesterday,
  timezone,
  nowLabel,
}: {
  lines: Line[]
  plans: Plan[]
  lastPoll: { at: string; fetched: number } | null // my latest inbox check ("YYYY-MM-DD HH:MM:SS"), from /status
  today: string
  yesterday: string
  timezone: string | null
  nowLabel: string // "10:32" on the server, so the first render matches
}) {
  const reduce = Boolean(useReducedMotion())
  const [collapsed, setCollapsed] = useState(false)
  const [open, setOpen] = useState(false) // below xl: the timeline opens as a drawer
  const [now, setNow] = useState(nowLabel)
  const [optimistic, setOptimistic] = useState<(Line & { approvalId: string })[]>([])
  const [flights, setFlights] = useState<Flight[]>([])
  const [mounted, setMounted] = useState(false)
  const asideRef = useRef<HTMLElement>(null)
  const pastRef = useRef<HTMLDivElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  useFocusTrap(asideRef, open)

  // Anything newer than what was on screen at first render is "new": it slides in and is briefly highlighted.
  const baseline = useRef<number | null>(null)
  if (baseline.current === null) baseline.current = Math.max(0, ...lines.map((l) => l.id))

  useEffect(() => {
    setMounted(true)
    try {
      setCollapsed(localStorage.getItem(KEY) === '1')
    } catch {}
    const tick = () => setNow(nowIn(timezone))
    tick()
    const id = window.setInterval(tick, 30_000)
    const onOpen = () => setOpen(true)
    window.addEventListener('ea:open-timeline', onOpen)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('ea:open-timeline', onOpen)
    }
  }, [timezone])

  useEffect(() => {
    if (!open) return
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    const onWide = () => window.matchMedia('(min-width: 1280px)').matches && setOpen(false)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', onWide)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onWide)
    }
  }, [open])

  // A decision just went through: catch its receipt. It shows at once, and the real log line replaces it on refresh.
  useEffect(() => {
    const onMoved = (e: Event) => {
      const d = (e as CustomEvent<ThreadMoved>).detail
      if (!d) return
      const at = `${today} ${nowIn(timezone)}:${String(new Date().getSeconds()).padStart(2, '0')}` // the principal's clock, like my log
      setOptimistic((xs) => [
        { id: -Date.now(), at, icon: d.tone === 'ok' ? 'Send' : 'Undo2', text: d.text, tone: d.tone, requestId: d.requestId ?? undefined, approvalId: d.approvalId },
        ...xs.filter((x) => x.approvalId !== d.approvalId),
      ])
      if (reduce || !d.from) return
      // Fly to the top of my past list if it's on screen, else to the collapsed rail, else to the Timeline button.
      const visible = (el: Element | null) => (el && el.getClientRects().length > 0 ? el.getBoundingClientRect() : null)
      const target =
        visible(pastRef.current) ?? visible(asideRef.current) ?? visible(document.querySelector('[data-timeline-button]'))
      if (!target) return
      const id = `${d.approvalId}-${Date.now()}`
      setFlights((fs) => [...fs, { id, text: d.text, from: d.from!, to: { x: target.left + 4, y: target.top + 2, w: Math.min(target.width, 280) } }])
    }
    window.addEventListener('ea:thread-moved', onMoved)
    return () => window.removeEventListener('ea:thread-moved', onMoved)
  }, [reduce, today, timezone])

  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(KEY, next ? '1' : '0')
    } catch {}
  }

  // The real log line has arrived: drop my stand-in.
  const realIds = new Set(lines.map((l) => l.approvalId).filter(Boolean))
  const pending = optimistic.filter((o) => !realIds.has(o.approvalId))

  // A quiet check leaves no log entry; show my latest one so an empty inbox still reads as work done.
  const past: Line[] = [...pending, ...lines]
  if (lastPoll && lastPoll.fetched === 0 && !past.some((l) => l.at >= lastPoll.at && l.icon === 'Inbox')) {
    past.push({ id: 0, at: lastPoll.at, icon: 'MailSearch', text: 'Checked your inbox — nothing new', tone: 'quiet' })
  }
  past.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : b.id - a.id))

  const heading = (d: string) => dayHeading(d, today, yesterday)
  const ghosts =
    mounted &&
    createPortal(
      <AnimatePresence>
        {flights.map((f) => (
          <motion.div
            key={f.id}
            aria-hidden="true"
            className="pointer-events-none fixed left-0 top-0 z-50 truncate rounded-lg border border-ok/30 bg-card px-3 py-1.5 text-[13px] text-ink shadow-[0_8px_24px_-12px_rgb(19_78_74/0.35)]"
            initial={{ x: f.from.x, y: f.from.y, width: f.from.w, opacity: 0.95 }}
            animate={{ x: f.to.x, y: f.to.y, width: f.to.w, opacity: [0.95, 1, 0] }}
            transition={{ duration: FLIGHT, ease: EASE, opacity: { duration: FLIGHT, times: [0, 0.75, 1] } }}
            onAnimationComplete={() => setFlights((fs) => fs.filter((x) => x.id !== f.id))}
          >
            {f.text}
          </motion.div>
        ))}
      </AnimatePresence>,
      document.body,
    )

  if (collapsed && !open) {
    return (
      <>
        {ghosts}
        <aside ref={asideRef} aria-label="My timeline" className="sticky top-0 hidden h-screen w-12 shrink-0 flex-col items-center border-l border-line bg-card py-4 xl:flex">
          <button
            type="button"
            onClick={toggle}
            aria-label="Show my timeline"
            aria-expanded={false}
            className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
          >
            <ChevronsLeft aria-hidden="true" className="size-4" />
          </button>
          <span className="mt-4 text-[12px] font-medium text-ink-soft [writing-mode:vertical-rl]">My timeline</span>
        </aside>
      </>
    )
  }

  let lastDay = ''
  return (
    <>
      {ghosts}
      <AnimatePresence>
        {open && (
          <motion.div
            key="scrim"
            aria-hidden="true"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-30 bg-ink/20 xl:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
          />
        )}
      </AnimatePresence>
      <aside
        ref={asideRef}
        aria-label="My timeline"
        role={open ? 'dialog' : undefined}
        aria-modal={open || undefined}
        tabIndex={open ? -1 : undefined}
        className={
          open
            ? `fixed inset-y-0 right-0 z-40 flex h-screen w-[min(340px,92vw)] flex-col border-l border-line bg-card shadow-2xl xl:hidden ${reduce ? '' : 'animate-in slide-in-from-right duration-300'}`
            : 'sticky top-0 hidden h-screen w-[300px] shrink-0 flex-col border-l border-line bg-card xl:flex'
        }
      >
        <div className="flex items-center justify-between px-5 pb-2 pt-5">
          <h2 className="font-heading text-[18px] font-medium tracking-tight">My timeline</h2>
          {open ? (
            <button
              type="button"
              onClick={() => setOpen(false)}
              ref={closeRef}
              aria-label="Close my timeline"
              className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
            >
              <X aria-hidden="true" className="size-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={toggle}
              aria-label="Hide my timeline"
              aria-expanded
              className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
            >
              <ChevronsRight aria-hidden="true" className="size-4" />
            </button>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          {/* coming up */}
          {plans.length > 0 && (
            <section aria-label="Coming up" className="pb-1">
              <p className="pb-1 pt-2 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-faint">Coming up</p>
              <ul className="space-y-0.5">
                <AnimatePresence initial={false}>
                  {[...plans].reverse().map((p) => {
                    const Icon = icons[p.icon] ?? Sparkles
                    return (
                      <motion.li
                        key={`${p.key}:${p.at}`}
                        layout={reduce ? false : 'position'}
                        initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        // A plan that happened slides down through the now line, into the past.
                        exit={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
                        transition={{ duration: reduce ? 0 : 0.35, ease: EASE }}
                        className="-mx-2 flex list-none gap-2.5 rounded-lg px-2 py-1.5"
                      >
                        <span className="w-10 shrink-0 pt-0.5 font-mono text-[11px] tabular-nums text-ink-faint">
                          {p.day ? <span className="block text-[9px] uppercase leading-3 tracking-wide">{p.day === 'Tomorrow' ? 'Tmrw' : p.day}</span> : null}
                          {p.time}
                        </span>
                        <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border border-dashed border-agent/50">
                          <Icon aria-hidden="true" className="size-2.5 text-agent/70" strokeWidth={2} />
                        </span>
                        <span className="min-w-0 text-[13px] leading-snug text-ink-soft">I&apos;ll {p.text.charAt(0).toLowerCase() + p.text.slice(1)}</span>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
            </section>
          )}

          {/* now */}
          <div className="relative my-2 flex items-center gap-2" aria-label={`Now, ${now}`}>
            <span className="relative inline-grid size-2 shrink-0 place-items-center text-agent">
              <span className={`size-2 rounded-full bg-current ${reduce ? '' : 'animate-breathe'}`} />
            </span>
            <span className="font-mono text-[11px] font-medium tabular-nums text-agent">Now · {now}</span>
            <span className="h-px flex-1 bg-agent/40" />
          </div>

          {/* done */}
          <div ref={pastRef}>
            {past.length === 0 ? (
              <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-[13px] leading-relaxed text-ink-soft">
                Nothing yet today — I&apos;ll note everything I do here.
              </p>
            ) : (
              <ul className="space-y-0.5">
                <AnimatePresence initial={false}>
                  {past.map((l) => {
                    const isNew = l.id < 0 || l.id > (baseline.current ?? 0)
                    const d = day(l.at)
                    const showDay = d !== lastDay && d !== today
                    lastDay = d
                    return (
                      <motion.li
                        key={l.approvalId && l.id < 0 ? `opt:${l.approvalId}` : l.id}
                        layout={reduce ? false : 'position'}
                        initial={isNew ? (reduce ? { opacity: 0 } : { opacity: 0, x: 24, height: 0 }) : false}
                        animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0, height: 'auto' }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.35, ease: 'easeOut' }}
                        className="relative list-none"
                      >
                        {showDay && (
                          <p className="pb-1 pt-3 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-ink-faint">{heading(d)}</p>
                        )}
                        <PastLine l={l} isNew={isNew} reduce={reduce} />
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
            )}
          </div>
        </div>

        <div className="border-t border-line px-5 py-3.5">
          <Link
            href="/activity"
            onClick={() => setOpen(false)}
            className="text-[13px] font-medium text-agent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
          >
            Everything I did →
          </Link>
        </div>
      </aside>
    </>
  )
}
