'use client'

import { useEffect, useState } from 'react'
import { parseAuditTime, relativeTime, summarizeSince } from '@/lib/narrate'
import type { AuditEntry } from '@/lib/types'

const KEY = 'ea:lastVisit'
const DAY = 86_400_000

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
function joinParts(parts: string[]) {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

type Ctx = { sinceMs: number; known: boolean; now: number; hour: number; dateLabel: string }

// Greeting + the one-paragraph story of what I did since the principal was last here.
// The last-visit time lives in this browser only; with none, the window is the last 24 hours and says so.
export default function Narrative({
  entries,
  pendingCount,
  coveredFromAt,
}: {
  entries: AuditEntry[] // already trimmed to the events summarizeSince reads
  pendingCount: number
  coveredFromAt: string | null // set when the log window was cut short: nothing older than this was fetched
}) {
  const [ctx, setCtx] = useState<Ctx | null>(null)

  useEffect(() => {
    const now = Date.now()
    let last: number | null = null
    try {
      const n = Number(localStorage.getItem(KEY))
      if (Number.isFinite(n) && n > 0 && n <= now) last = n
    } catch {}
    const d = new Date(now)
    setCtx({
      sinceMs: last ?? now - DAY,
      known: last !== null,
      now,
      hour: d.getHours(),
      dateLabel: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }),
    })

    const save = () => {
      try {
        localStorage.setItem(KEY, String(Date.now()))
      } catch {}
    }
    const onHide = () => {
      if (document.visibilityState === 'hidden') save()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', save)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', save)
      // Ignore the instant mount/unmount of dev strict mode: only a real stay counts as a visit.
      if (Date.now() - now > 2000) save()
    }
  }, [])

  const greeting = !ctx ? 'Hello' : ctx.hour < 12 ? 'Good morning' : ctx.hour < 18 ? 'Good afternoon' : 'Good evening'

  let body: string | null = null
  if (ctx) {
    // If the fetched log doesn't reach back to the last visit, only describe what it does cover.
    const coveredMs = coveredFromAt ? parseAuditTime(coveredFromAt) : 0
    const truncated = coveredMs > ctx.sinceMs
    const sinceMs = truncated ? coveredMs : ctx.sinceMs
    const rel = relativeTime(sinceMs, ctx.now)
    const lead = truncated
      ? `Looking back as far as my recent log goes, ${rel}`
      : ctx.known
        ? rel === 'just now'
          ? 'Since you were last here a moment ago'
          : `Since you were last here, ${rel}`
        : 'In the last 24 hours'
    const s = summarizeSince(entries, sinceMs)
    const parts: string[] = []
    if (s.emailsRead) parts.push(`read ${plural(s.emailsRead, 'email', 'emails')}`)
    if (s.repliesDrafted) parts.push(`drafted ${plural(s.repliesDrafted, 'reply', 'replies')}`)
    if (s.meetingsProposed) parts.push(`proposed ${plural(s.meetingsProposed, 'meeting', 'meetings')}`)
    if (s.held) parts.push(`held ${s.held} for you`)
    if (s.meetingsPrepared) parts.push(`prepared ${plural(s.meetingsPrepared, 'meeting', 'meetings')}`)
    if (s.setAside) parts.push(`set aside ${plural(s.setAside, 'newsletter or no-reply email', 'newsletters and no-reply emails')}`)
    if (s.briefs) parts.push('wrote your briefing')
    if (s.quotaHits) parts.push(`hit my AI limit ${plural(s.quotaHits, 'time', 'times')}`)
    const need = pendingCount > 0 ? ` ${pendingCount === 1 ? '1 thing needs' : `${pendingCount} things need`} you.` : ''
    if (parts.length === 0) {
      body =
        pendingCount > 0
          ? `Nothing new, but ${pendingCount === 1 ? '1 thing still needs' : `${pendingCount} things still need`} you.`
          : ctx.known
            ? "Quiet since you left. I've been watching — nothing needed you."
            : "Quiet over the last 24 hours. I've been watching — nothing needed you."
    } else {
      body = `${lead}, I ${joinParts(parts)}.${need}`
    }
  }

  return (
    <div>
      <p className="mb-3 h-4 font-mono text-[12px] font-medium uppercase tracking-[0.16em] text-agent">{ctx?.dateLabel ?? ''}</p>
      <h1 className="font-heading text-[40px] font-medium leading-[1.05] tracking-tight sm:text-[56px]">{greeting}.</h1>
      {body ? (
        <p className="mt-4 max-w-[34ch] animate-ink-in font-reading text-[24px] leading-[1.4] text-ink-soft sm:max-w-[44ch] sm:text-[28px]">{body}</p>
      ) : (
        <div aria-hidden="true" className="mt-5 h-16 max-w-[44ch] animate-shimmer rounded-lg bg-card-2" />
      )}
    </div>
  )
}
