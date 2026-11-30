'use client'

import Link from 'next/link'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowRight, CheckCheck } from 'lucide-react'
import DecisionCard from '@/components/decision-card'
import type { Approval } from '@/lib/types'

// The top pending decisions, as full Decision cards, then a link to the rest.
export default function NeedsYou({
  approvals,
  total,
  account,
  why,
}: {
  approvals: Approval[] // already the top few
  total: number
  account: string | null
  why: Record<string, string>
}) {
  const reduce = useReducedMotion()

  if (total === 0) {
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
          {approvals.map((a) => (
            <motion.div
              key={a.id}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
            >
              <DecisionCard a={a} account={account} why={why[a.id]} compact />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
      <Link
        href="/decide"
        className="group mt-4 inline-flex min-h-10 items-center gap-1.5 font-nav text-[15px] font-medium text-agent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
      >
        See all {total}
        <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" />
      </Link>
    </div>
  )
}
