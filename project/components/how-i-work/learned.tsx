'use client'

import { motion, useReducedMotion } from 'motion/react'
import { Brain } from 'lucide-react'
import { Panel } from '@/components/dashboard'

export type Learned = {
  total: number
  approved: number
  rejected: number
  editedCount: number
  avgLengthChangePct: number | null
  lengthSamples: number
  byType: Record<string, { approved: number; rejected: number }>
}

const TYPE_LABEL: Record<string, string> = {
  reply: 'Replies', meeting: 'Meetings', payment: 'Payments', travel: 'Travel', sensitive: 'Sensitive mail', review: 'Needs-review mail', unknown: 'Other',
}

export default function LearnedPanel({ learned: l }: { learned: Learned }) {
  const reduce = useReducedMotion()
  const withoutEdits = Math.max(0, l.approved - l.editedCount)
  const types = Object.entries(l.byType).sort((a, b) => b[1].approved + b[1].rejected - (a[1].approved + a[1].rejected))
  const pct = l.avgLengthChangePct

  return (
    <Panel aria-labelledby="learned-heading">
      <div className="flex items-center gap-2.5">
        <Brain aria-hidden="true" className="size-4 text-agent" strokeWidth={1.8} />
        <h2 id="learned-heading" className="font-heading text-[22px] font-medium tracking-tight">What I&apos;ve learned about you</h2>
      </div>

      {l.total === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center font-reading text-[17px] text-ink-soft">
          You haven&apos;t decided anything I prepared yet, so I haven&apos;t learned anything. Once you approve or pass on a few things, what I notice will show up here.
        </p>
      ) : (
        <>
          <p className="mt-4 font-reading text-[20px] leading-snug text-ink">
            You&apos;ve approved <strong className="font-semibold text-agent">{l.approved}</strong> of <strong className="font-semibold">{l.total}</strong> things I prepared
            {l.approved > 0 && <> · {withoutEdits} without edits</>}.
          </p>
          {pct !== null && l.lengthSamples > 0 && Math.abs(pct) >= 5 && (
            <p className="mt-2 font-reading text-[18px] leading-snug text-ink-soft">
              When you edit my replies, you usually make them ~{Math.abs(pct)}% {pct < 0 ? 'shorter' : 'longer'}
              <span className="text-[14px] text-ink-faint"> (from {l.lengthSamples} {l.lengthSamples === 1 ? 'edit' : 'edits'})</span>.
            </p>
          )}

          <ul className="mt-5 space-y-3.5" aria-label="Approval rate by type">
            {types.map(([t, v], i) => {
              const n = v.approved + v.rejected
              const rate = n ? (v.approved / n) * 100 : 0
              return (
                <li key={t}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                    <span className="font-medium text-ink">{TYPE_LABEL[t] ?? t}</span>
                    <span className="tabular-nums text-ink-soft">
                      {v.approved} of {n} approved
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-card-2" role="img" aria-label={`${Math.round(rate)}% approved`}>
                    <motion.div
                      className="h-full rounded-full bg-agent"
                      initial={reduce ? false : { width: 0 }}
                      animate={{ width: `${rate}%` }}
                      transition={{ duration: 0.7, delay: 0.1 + i * 0.08, ease: [0.22, 1, 0.36, 1] }}
                    />
                  </div>
                </li>
              )
            })}
          </ul>

          <p className="mt-5 border-t border-line pt-3 text-[12.5px] text-ink-soft">
            Based on your last {l.total} {l.total === 1 ? 'decision' : 'decisions'}
            {l.total < 10 ? ' — that is still a small sample, so treat it as a first impression.' : '.'}
          </p>
        </>
      )}
    </Panel>
  )
}
