'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { CalendarClock } from 'lucide-react'

export type InboxRow = {
  id: string
  name: string
  subject: string
  when: string
  kind: string
  label: string
  tone: 'agent' | 'you' | 'ok' | 'quiet'
  group: 'needs' | 'handled' | 'waiting'
  reason?: string
}

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'needs', label: 'Needs you' },
  { key: 'handled', label: 'Handled' },
  { key: 'waiting', label: 'Waiting' },
] as const
type Key = (typeof FILTERS)[number]['key']

const chipTone = {
  agent: 'bg-agent-soft text-agent',
  you: 'bg-you-soft text-you',
  ok: 'bg-ok-soft text-ok',
  quiet: 'bg-card-2 text-ink-soft',
}
const bar = { agent: 'bg-agent', you: 'bg-you', ok: 'bg-ok', quiet: 'bg-line-strong' }

export default function InboxList({ rows }: { rows: InboxRow[] }) {
  const reduce = useReducedMotion()
  const [filter, setFilter] = useState<Key>('all')
  const count = (k: Key) => (k === 'all' ? rows.length : rows.filter((r) => r.group === k).length)
  const shown = filter === 'all' ? rows : rows.filter((r) => r.group === filter)

  return (
    <div>
      <div role="group" aria-label="Filter mail" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => {
          const on = filter === f.key
          return (
            <button
              key={f.key}
              type="button"
              aria-pressed={on}
              onClick={() => setFilter(f.key)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 font-nav text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent ${
                on ? 'border-agent bg-agent text-white' : 'border-line bg-card text-ink-soft hover:bg-card-2'
              }`}
            >
              {f.label}
              <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${on ? 'bg-white/20' : 'bg-card-2'}`}>{count(f.key)}</span>
            </button>
          )
        })}
      </div>

      {shown.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line-strong px-4 py-10 text-center font-reading text-[17px] text-ink-soft">
          {filter === 'needs' ? 'Nothing is waiting on you. I have it covered.' : 'Nothing here right now.'}
        </p>
      ) : (
        <ul className="space-y-2.5">
          <AnimatePresence initial>
            {shown.map((r, i) => (
              <motion.li
                key={r.id}
                layout={reduce ? false : 'position'}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4, delay: Math.min(i, 10) * 0.04, ease: [0.22, 1, 0.36, 1] }}
                className="relative list-none overflow-hidden rounded-2xl border border-line bg-card p-4 pl-5 shadow-[0_1px_2px_rgb(19_78_74/0.04)] sm:p-5 sm:pl-6"
              >
                <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1 ${bar[r.tone]}`} />
                <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-card-2 font-heading text-[15px] text-ink-soft">
                      {r.kind === 'meeting' ? <CalendarClock className="size-4" strokeWidth={1.8} /> : r.name.charAt(0).toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[15px] leading-5">
                        <strong className="font-semibold text-ink">{r.name}</strong>
                        <span className="px-1.5 text-ink-faint">·</span>
                        <span className="font-mono text-[12px] tabular-nums text-ink-soft">{r.when}</span>
                      </p>
                      <p className="truncate font-reading text-[17px] leading-6 text-ink">{r.subject}</p>
                    </div>
                  </div>
                  <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 font-nav text-[12.5px] font-medium ${chipTone[r.tone]}`}>
                    {r.label === 'Waiting for me' && (
                      <span aria-hidden="true" className="size-1.5 animate-breathe rounded-full bg-current motion-reduce:animate-none" />
                    )}
                    {r.label}
                  </span>
                </div>
                {r.reason && <p className="mt-2.5 font-reading text-[15px] italic leading-snug text-ink-soft sm:pl-12">Why: {r.reason}</p>}
                {r.group === 'needs' && (
                  <p className="mt-2.5 sm:pl-12">
                    <Link href="/decide" className="text-[13px] font-medium text-agent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent">
                      Review it with me →
                    </Link>
                  </p>
                )}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
    </div>
  )
}
