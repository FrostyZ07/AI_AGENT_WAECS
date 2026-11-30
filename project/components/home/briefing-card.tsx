'use client'

import { useState } from 'react'
import { ChevronDown, RefreshCw, Sparkles } from 'lucide-react'
import { generateBriefAction } from '@/app/actions'
import ActionButton from '@/components/action-button'
import SpeakButton from '@/components/speak-button'

// Today's briefing in my own words: a few lines first, the rest on request.
export default function BriefingCard({ text, label, briefTime }: { text: string | null; label: string | null; briefTime: string }) {
  const [open, setOpen] = useState(false)
  const long = !!text && (text.length > 260 || text.split('\n').length > 3)

  if (!text) {
    return (
      <div className="flex flex-col gap-4 rounded-2xl border border-dashed border-line-strong bg-card/60 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <p className="font-reading text-[21px] leading-snug text-ink-soft">I&apos;ll write your briefing at {briefTime}.</p>
        <ActionButton action={generateBriefAction} label="Write it now" pendingLabel="Writing…" icon={<Sparkles className="size-4" />} />
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-line bg-card p-6 shadow-[0_1px_2px_rgb(19_78_74/0.05),0_16px_40px_-20px_rgb(19_78_74/0.22)] sm:p-8">
      <div className="mb-4 flex items-start justify-between gap-3">
        <p className="flex items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-agent">
          <Sparkles aria-hidden="true" className="size-3.5" />
          {label}
        </p>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <SpeakButton text={text} label="Play" />
          <ActionButton action={generateBriefAction} label="Refresh" pendingLabel="Writing…" icon={<RefreshCw className="size-3.5" />} variant="secondary" />
        </div>
      </div>
      <p className={`max-w-[62ch] whitespace-pre-wrap font-reading text-[20px] leading-[1.6] text-ink sm:text-[22px] ${open ? '' : 'line-clamp-3'}`}>{text}</p>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="mt-3 inline-flex min-h-8 items-center gap-1 text-[14px] font-medium text-agent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
        >
          <ChevronDown aria-hidden="true" className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          {open ? 'Show less' : 'Expand'}
        </button>
      )}
    </div>
  )
}
