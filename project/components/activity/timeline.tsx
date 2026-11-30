'use client'

import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import {
  Archive, BadgeCheck, BellRing, CalendarCheck, CalendarPlus, CheckCheck, ChevronDown, CircleHelp, FileText, Flag, Hourglass,
  Inbox, ListChecks, ListPlus, MailOpen, NotebookPen, Send, ShieldAlert, ShieldOff, Sparkles, TriangleAlert, Undo2, Wrench,
  type LucideIcon,
} from 'lucide-react'
import type { Line } from '@/lib/narrate'

const icons: Record<string, LucideIcon> = {
  Archive, BadgeCheck, BellRing, CalendarCheck, CalendarPlus, CheckCheck, CircleHelp, FileText, Flag, Hourglass, Inbox,
  ListChecks, ListPlus, MailOpen, NotebookPen, Send, ShieldAlert, ShieldOff, Sparkles, TriangleAlert, Undo2, Wrench,
}

const toneText: Record<Line['tone'], string> = {
  agent: 'text-agent', you: 'text-you', ok: 'text-ok', warn: 'text-warn', danger: 'text-danger', quiet: 'text-ink-faint',
}
const toneRing: Record<Line['tone'], string> = {
  agent: 'bg-agent-soft', you: 'bg-you-soft', ok: 'bg-ok-soft', warn: 'bg-warn-soft', danger: 'bg-danger-soft', quiet: 'bg-card-2',
}

export type StoryView = {
  key: string
  headline: string
  rel: string
  hhmm: string
  steps: Line[]
  raw: { id: number; at: string; event: string; details: Record<string, unknown> }[]
}
export type DayGroup = { label: string; stories: StoryView[] }

const stepTime = (at: string) => at.match(/[T ](\d{2}:\d{2})/)?.[1] ?? ''

function StoryCard({ s, index }: { s: StoryView; index: number }) {
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  return (
    <motion.article
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: Math.min(index, 10) * 0.05, ease: [0.22, 1, 0.36, 1] }}
      className="rounded-2xl border border-line bg-card p-4 shadow-[0_1px_2px_rgb(19_78_74/0.04)] sm:p-5"
    >
      <header className="flex items-start justify-between gap-3">
        <h3 className="font-heading text-[18px] font-medium leading-snug tracking-tight">{s.headline}</h3>
        <span className="shrink-0 pt-1 font-mono text-[11.5px] tabular-nums text-ink-faint" title={s.hhmm}>
          {s.rel}
        </span>
      </header>

      <ol className="mt-3.5 space-y-0">
        {s.steps.map((l, i) => {
          const Icon = icons[l.icon] ?? Sparkles
          return (
            <li key={l.id} className="relative flex gap-3 pb-3 last:pb-0">
              {i < s.steps.length - 1 && <span aria-hidden="true" className="absolute bottom-0 left-[13px] top-7 w-px bg-line-strong" />}
              <span className={`relative grid size-[27px] shrink-0 place-items-center rounded-full ${toneRing[l.tone]}`}>
                <Icon aria-hidden="true" className={`size-3.5 ${toneText[l.tone]}`} strokeWidth={1.9} />
              </span>
              <p className={`min-w-0 flex-1 pt-[3px] text-[14px] leading-snug ${l.tone === 'quiet' ? 'text-ink-soft' : 'text-ink'}`}>
                {l.text}
                <span className="ml-2 font-mono text-[11px] tabular-nums text-ink-faint">{stepTime(l.at)}</span>
              </p>
            </li>
          )
        })}
      </ol>

      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="mt-3 inline-flex items-center gap-1 rounded-md font-mono text-[11.5px] text-ink-faint hover:text-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
      >
        <ChevronDown aria-hidden="true" className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        Technical details
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.pre
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="mt-2 max-h-80 overflow-auto rounded-lg border border-line bg-card-2 p-3 font-mono text-[11.5px] leading-relaxed text-ink-soft"
          >
            {JSON.stringify(s.raw, null, 2)}
          </motion.pre>
        )}
      </AnimatePresence>
    </motion.article>
  )
}

export default function ActivityTimeline({ groups }: { groups: DayGroup[] }) {
  let n = 0
  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <section key={g.label} aria-label={g.label}>
          <div className="mb-3 flex items-center gap-3">
            <h2 className="font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-ink-soft">{g.label}</h2>
            <span aria-hidden="true" className="h-px flex-1 bg-line-strong" />
          </div>
          <div className="space-y-3">
            {g.stories.map((s) => (
              <StoryCard key={s.key} s={s} index={n++} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
