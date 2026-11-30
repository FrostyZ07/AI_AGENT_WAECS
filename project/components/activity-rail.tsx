'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  Archive, BadgeCheck, BellRing, CalendarCheck, CalendarPlus, ChevronsLeft, ChevronsRight, CheckCheck, CircleHelp,
  FileText, Flag, Hourglass, Inbox, ListChecks, ListPlus, MailOpen, NotebookPen, Send, ShieldAlert, ShieldOff,
  Sparkles, TriangleAlert, Undo2, type LucideIcon,
} from 'lucide-react'
import { dayHeading, type Line } from '@/lib/narrate'

const icons: Record<string, LucideIcon> = {
  Archive, BadgeCheck, BellRing, CalendarCheck, CalendarPlus, CheckCheck, CircleHelp, FileText, Flag, Hourglass, Inbox,
  ListChecks, ListPlus, MailOpen, NotebookPen, Send, ShieldAlert, ShieldOff, Sparkles, TriangleAlert, Undo2,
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

// today / yesterday are "YYYY-MM-DD" strings (computed on the server) so day headings render identically on both sides.
export default function ActivityRail({ lines, today, yesterday }: { lines: Line[]; today: string; yesterday: string }) {
  const reduce = useReducedMotion()
  const [collapsed, setCollapsed] = useState(false)
  // Anything newer than what was on screen at first render is "new": it slides in and is briefly highlighted.
  const baseline = useRef<number | null>(null)
  if (baseline.current === null) baseline.current = Math.max(0, ...lines.map((l) => l.id))

  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem(KEY) === '1')
    } catch {}
  }, [])
  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    try {
      localStorage.setItem(KEY, next ? '1' : '0')
    } catch {}
  }

  const heading = (d: string) => dayHeading(d, today, yesterday)

  if (collapsed) {
    return (
      <aside aria-label="What I've done" className="sticky top-0 hidden h-screen w-12 shrink-0 flex-col items-center border-l border-line bg-card py-4 xl:flex">
        <button
          type="button"
          onClick={toggle}
          aria-label="Show what I've done"
          aria-expanded={false}
          className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
        >
          <ChevronsLeft aria-hidden="true" className="size-4" />
        </button>
        <span className="mt-4 text-[12px] font-medium text-ink-soft [writing-mode:vertical-rl]">What I&apos;ve done</span>
      </aside>
    )
  }

  let lastDay = ''
  return (
    <aside aria-label="What I've done" className="sticky top-0 hidden h-screen w-[320px] shrink-0 flex-col border-l border-line bg-card xl:flex">
      <div className="flex items-center justify-between px-5 pb-3 pt-5">
        <h2 className="font-heading text-[18px] font-medium tracking-tight">What I&apos;ve done</h2>
        <button
          type="button"
          onClick={toggle}
          aria-label="Hide what I've done"
          aria-expanded
          className="grid size-8 place-items-center rounded-lg text-ink-soft hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
        >
          <ChevronsRight aria-hidden="true" className="size-4" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
        {lines.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line-strong px-4 py-6 text-center text-[13px] leading-relaxed text-ink-soft">
            Nothing yet today — I&apos;ll note everything I do here.
          </p>
        ) : (
          <ul className="space-y-0.5">
            <AnimatePresence initial={false}>
              {lines.map((l) => {
                const Icon = icons[l.icon] ?? Sparkles
                const isNew = l.id > (baseline.current ?? 0)
                const d = day(l.at)
                const showDay = d !== lastDay
                lastDay = d
                const body = (
                  <>
                    <span className="w-10 shrink-0 pt-0.5 font-mono text-[11px] tabular-nums text-ink-faint">{hhmm(l.at)}</span>
                    <Icon aria-hidden="true" className={`mt-0.5 size-4 shrink-0 ${toneClass[l.tone]}`} strokeWidth={1.8} />
                    <span className={`min-w-0 text-[13px] leading-snug ${l.tone === 'quiet' ? 'text-ink-soft' : 'text-ink'}`}>{l.text}</span>
                  </>
                )
                return (
                  <motion.li
                    key={l.id}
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
                      <Link href={l.href} className="relative -mx-2 flex gap-2.5 rounded-lg px-2 py-1.5 hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent">
                        {body}
                      </Link>
                    ) : (
                      <div className="relative -mx-2 flex gap-2.5 px-2 py-1.5">{body}</div>
                    )}
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <div className="border-t border-line px-5 py-3.5">
        <Link href="/activity" className="text-[13px] font-medium text-agent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent">
          Everything I did →
        </Link>
      </div>
    </aside>
  )
}
