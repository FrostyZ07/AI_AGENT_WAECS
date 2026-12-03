// What I'm going to do next, from my real schedule (/status) and state. Pure TypeScript, no React.
// Nothing here is invented: a plan whose time I don't know is left out.
import type { Meeting, Status } from '@/lib/types'
import { redraftPhrase, type Redraft } from '@/lib/thread'

export type Plan = {
  key: 'poll' | 'brief' | 'watchdog'
  at: string // ISO or "HH:MM", for ordering
  time: string // "10:40", as written in my schedule
  day: string | null // null = today, else "Tomorrow" / "Fri"
  icon: string // lucide icon name
  text: string
}

const WATCHDOG_DELAY_MIN = 30 // agent-api BRIEF_CHECK_DELAY
const MAX_PLANS = 3

const clock = (s: string | null | undefined) => s?.match(/[T ](\d{2}:\d{2})/)?.[1] ?? null
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}
const fromMin = (n: number) => `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`

/** "10:40": when I next check the inbox, or null if my scheduler isn't running. */
export const nextCheckAt = (status: Status | null) => clock(status?.nextPollAt)

/** Current "HH:MM" in the principal's timezone. */
export function nowIn(tz?: string | null, at = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: tz || undefined, hour: '2-digit', minute: '2-digit', hour12: false }).format(at)
  } catch {
    return `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  }
}

function dayOf(iso: string, today: string): string | null {
  const d = iso.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d === today) return null
  const t = Date.parse(`${today}T12:00:00`)
  const x = Date.parse(`${d}T12:00:00`)
  if (Math.round((x - t) / 86_400_000) === 1) return 'Tomorrow'
  return new Date(x).toLocaleDateString('en-GB', { weekday: 'short' })
}

function withRewrites(base: string, redrafts: Redraft[]): string {
  const queued = redrafts.filter((r) => r.state !== 'stalled')
  if (queued.length === 0) return base
  if (queued.length === 1) return `${base} and rewrite ${redraftPhrase(queued[0])}`
  return `${base} and rewrite ${queued.length} drafts`
}

export function upcomingPlans(input: {
  status: Status | null
  briefTime: string | null // "HH:MM"
  timezone: string | null
  briefGeneratedAt: string | null // "YYYY-MM-DD HH:MM..."
  meetings: Meeting[]
  redrafting: Redraft[]
  today: string // YYYY-MM-DD in the principal's timezone
  now?: Date
}): Plan[] {
  const { status, today } = input
  if (!status) return []
  const plans: Plan[] = []

  const pollTime = clock(status.nextPollAt)
  if (status.nextPollAt && pollTime) {
    plans.push({
      key: 'poll',
      at: status.nextPollAt,
      time: pollTime,
      day: dayOf(status.nextPollAt, today),
      icon: 'Inbox',
      text: withRewrites('Check your inbox', input.redrafting),
    })
  }

  const briefTime = clock(status.nextBriefAt)
  if (status.nextBriefAt && briefTime) {
    // The brief run first preps meetings with guests for its own day (prepare_upcoming), skipping all-day events.
    const offset = dayOf(status.nextBriefAt, today) ? 1 : 0
    const n = input.meetings.filter((m) => m.day === offset && !m.allDay && (m.attendeeEmails?.length ?? 0) > 0).length
    plans.push({
      key: 'brief',
      at: status.nextBriefAt,
      time: briefTime,
      day: dayOf(status.nextBriefAt, today),
      icon: 'Sparkles',
      text: n > 0 ? `Write your briefing and prep ${n} ${n === 1 ? 'meeting' : 'meetings'}` : 'Write your briefing',
    })
  }

  // The watchdog: only while today's briefing is late and the retry hasn't happened yet. Needs the scheduler running.
  if (input.briefTime && status.nextPollAt && input.briefGeneratedAt?.slice(0, 10) !== today) {
    const now = toMin(nowIn(input.timezone, input.now))
    const due = toMin(input.briefTime)
    const retry = due + WATCHDOG_DELAY_MIN
    if (now >= due && now < retry) {
      const t = fromMin(retry)
      plans.push({
        key: 'watchdog',
        at: `${today}T${t}`,
        time: t,
        day: null,
        icon: 'ShieldCheck',
        text: `If your briefing hasn't gone out by ${t}, try again and tell you`,
      })
    }
  }

  const ms = (p: Plan) => Date.parse(p.at) || 0
  return plans.sort((a, b) => ms(a) - ms(b)).slice(0, MAX_PLANS)
}
