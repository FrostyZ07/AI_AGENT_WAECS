import Link from 'next/link'
import { ArrowRight, Brain } from 'lucide-react'

// A slim footer on Home: what I've learned from your decisions so far. Nothing shown until there is data.
export default function LearningTeaser({ approved, total, editedCount }: { approved: number; total: number; editedCount: number }) {
  if (total === 0) return null
  const without = Math.max(0, approved - editedCount)
  return (
    <Link
      href="/how-i-work"
      className="group flex items-center gap-3 rounded-xl border border-line bg-card/70 px-4 py-3 transition hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
    >
      <Brain aria-hidden="true" className="size-4 shrink-0 text-agent" strokeWidth={1.8} />
      <p className="min-w-0 flex-1 font-reading text-[17px] leading-snug text-ink-soft">
        I&apos;m learning how you like it: you approved <strong className="font-semibold text-ink">{approved}</strong> of {total}
        {approved > 0 && <> · {without} without edits</>}
      </p>
      <span className="inline-flex shrink-0 items-center gap-1 font-nav text-[14px] font-medium text-agent">
        <span className="hidden sm:inline">How I work</span>
        <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  )
}
