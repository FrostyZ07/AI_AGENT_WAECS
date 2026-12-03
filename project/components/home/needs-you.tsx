'use client'

import Link from 'next/link'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, CheckCheck } from 'lucide-react'
import { ArrivalGlow, useArrivals } from '@/components/arrival'
import DecisionCard from '@/components/decision-card'
import RedraftStub from '@/components/redraft-stub'
import { useMotion } from '@/lib/motion'
import { threadItems, type Threads } from '@/lib/thread'
import type { Approval } from '@/lib/types'

const TOP = 3

// The top pending decisions, as full Decision cards, with any drafts I'm rewriting in their place, then a link to the rest.
export default function NeedsYou({
  approvals,
  account,
  why,
  threads,
  nextAt,
  busy,
}: {
  approvals: Approval[] // every pending approval, oldest first
  account: string | null
  why: Record<string, string>
  threads: Pick<Threads, 'lineage' | 'redrafting' | 'order' | 'threadKey'>
  nextAt: string | null
  busy: boolean
}) {
  const { reduce, t } = useMotion()
  const total = approvals.length
  const isNew = useArrivals(approvals.map((a) => a.id))

  // Stubs always show; cards are capped at the top few.
  let cards = 0
  const items = threadItems(approvals, threads).filter((it) => it.kind === 'stub' || cards++ < TOP)

  if (items.length === 0) {
    return (
      <div className="flex items-center gap-4 rounded-2xl border border-line bg-card/70 p-6 sm:p-7">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ok-soft text-ok">
          <CheckCheck aria-hidden="true" className="size-5" />
        </span>
        <p className="font-reading text-[21px] leading-snug text-ink-soft">You&apos;re all clear. I&apos;ll bring you anything new.</p>
      </div>
    )
  }

  return (
    <div>
      <div className="space-y-4">
        <AnimatePresence initial={false}>
          {items.map((it) => (
            <motion.div
              key={it.key}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={t}
              className="relative"
            >
              {it.kind === 'card' ? (
                <>
                  <ArrivalGlow show={isNew(it.a.id)} />
                  <div className="relative">
                    <DecisionCard a={it.a} account={account} why={why[it.a.id]} lineage={threads.lineage[it.a.id]} nextAt={nextAt} compact />
                  </div>
                </>
              ) : (
                <RedraftStub approvalId={it.r.approvalId} requestId={it.r.requestId} type={it.r.type} who={it.r.who} note={it.r.note} state={it.r.state} nextAt={nextAt} busy={busy} />
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      {total > 0 ? (
        <Link
          href="/decide"
          className="group mt-4 inline-flex min-h-10 items-center gap-1.5 font-nav text-[15px] font-medium text-agent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
        >
          See all {total}
          <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" />
        </Link>
      ) : (
        <p className="mt-4 text-[14px] text-ink-soft">Nothing else needs you right now.</p>
      )}
    </div>
  )
}
