import Handover from '@/components/handover'
import LearningTeaser from '@/components/home/learning-teaser'
import SpeakButton from '@/components/speak-button'
import BriefingCard from '@/components/home/briefing-card'
import MyDay, { type DayFollowUp, type DayMeeting } from '@/components/home/my-day'
import Narrative from '@/components/home/narrative'
import NeedsYou from '@/components/home/needs-you'
import Reveal from '@/components/home/reveal'
import SectionHead from '@/components/home/section'
import SetAside, { type SlipDay, type SlipDecided } from '@/components/home/set-aside'
import { ErrorNotice } from '@/components/dashboard'
import { getAudit, getKpis, getState, getStatus } from '@/lib/api'
import { approvalWhy, decidedEntries, firstBriefLine, firstName, learnProfile, needsScript, stampLabel, todayIn, trimSummaryEntries } from '@/lib/narrate'
import { nextCheckAt } from '@/lib/plans'
import { buildThreads } from '@/lib/thread'
import type { Approval } from '@/lib/types'

export const metadata = { title: 'Home' }

const AUDIT_LIMIT = 300
function decidedText(a: Approval, approved: boolean): string {
  const who = firstName(a.from)
  const subj = a.subject || a.title || a.summary
  if (!approved) return a.type === 'reply' ? `Dropped the reply to ${who}` : a.type === 'meeting' ? `Dropped the meeting with ${who}` : `Said not this to '${subj}'`
  if (a.type === 'reply') return `Sent reply to ${who}`
  if (a.type === 'meeting') return `Invited guests to ${a.title || subj}`
  if (a.type === 'review') return `Marked '${subj}' as handled`
  return `Signed off '${subj}'`
}

const minutesLabel = (m: number) => (m < 60 ? `${Math.round(m)} min` : `${(m / 60).toFixed(1)} h`)

export default async function HomePage() {
  const [{ data, error }, { data: kpis }, { data: status }, audit, skipped, triage, guard, decidedLog] = await Promise.all([
    getState(),
    getKpis(),
    getStatus(),
    getAudit({ limit: AUDIT_LIMIT }),
    getAudit({ limit: 500, event: 'mail_skipped' }),
    getAudit({ limit: 500, event: 'triage' }),
    getAudit({ limit: 300, event: 'guardrail_escalation' }),
    getAudit({ limit: 500, event: 'approval_decided' }),
  ])
  if (!data) return <ErrorNotice>{error}</ErrorNotice>

  const tz = data.settings.timezone
  const today = todayIn(tz)
  const pending = data.approvals.filter((a) => a.status === 'pending')
  const why = approvalWhy(pending, triage.data?.entries ?? [], guard.data?.entries ?? [])

  // Narrated summary input. If the 300-entry window is full, the oldest entry is as far back as I can honestly count.
  const entries = audit.data?.entries ?? []
  const { lineage, redrafting, order, threadKey } = buildThreads(data.approvals, data.requests, entries)
  const coveredFromAt = entries.length >= AUDIT_LIMIT ? entries[entries.length - 1].at : null

  // Briefing: say when it was written, and which day if it is not today's.
  const brief = data.brief
  let briefLabel: string | null = null
  if (brief) {
    const date = brief.generatedAt.slice(0, 10)
    const time = brief.generatedAt.slice(11, 16)
    briefLabel =
      date === today
        ? `Today's briefing · written by me at ${time}`
        : `Your last briefing · written by me on ${stampLabel(`${date} ${time}`, today).replace(/ \d\d:\d\d$/, '')} at ${time}`
  }

  // My day
  const dayMeetings: DayMeeting[] = data.meetings
    .filter((m) => m.day === 0)
    .map((m) => ({
      id: m.id,
      title: m.title,
      start: m.start,
      end: m.end,
      attendees: m.attendees,
      allDay: Boolean(m.allDay),
      canPrep: !m.allDay && (m.attendeeEmails?.length ?? 0) > 0,
      prepAt: m.prepAt ?? null,
      prepNote: m.prepAt ? (m.prepNote ?? null) : null,
      docs: m.docs?.length ?? 0,
    }))
  const followUps: DayFollowUp[] = data.followUps
    .filter((f) => !f.done)
    .map((f) => ({ id: f.id, task: f.task, owner: f.owner, due: f.due, overdue: Boolean(f.overdue) }))

  // Set aside: newsletters per day for the last 7 days, and the latest 5 decisions.
  const first = new Date(Date.parse(`${today}T12:00:00Z`) - 6 * 86_400_000).toISOString().slice(0, 10)
  const perDay = new Map<string, number>()
  for (const e of skipped.data?.entries ?? []) {
    const day = e.at.slice(0, 10)
    const n = typeof e.details?.count === 'number' ? e.details.count : 0
    if (day >= first && day <= today && n > 0) perDay.set(day, (perDay.get(day) ?? 0) + n)
  }
  const days: SlipDay[] = [...perDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([key, count]) => ({
      key,
      count,
      label: key === today ? 'Today' : new Date(`${key}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' }),
    }))

  const byId = new Map(data.approvals.map((a) => [a.id, a]))
  const seen = new Set<string>()
  const decided: SlipDecided[] = []
  for (const d of decidedEntries(decidedLog.data?.entries ?? [])) {
    const a = byId.get(d.approvalId)
    if (!a || seen.has(a.id) || (d.status !== 'approved' && d.status !== 'rejected')) continue
    seen.add(a.id)
    decided.push({ key: a.id, text: decidedText(a, d.status === 'approved'), when: stampLabel(d.at, today), approved: d.status === 'approved' })
    if (decided.length === 5) break
  }

  // This month (kpis cover the last N days). Zero and null parts are left out.
  const month: string[] = []
  if (kpis) {
    if (kpis.repliesSent > 0) month.push(`I sent ${kpis.repliesSent} ${kpis.repliesSent === 1 ? 'reply' : 'replies'} you approved`)
    if (kpis.avgReplyMinutes !== null) month.push(`avg reply ${minutesLabel(kpis.avgReplyMinutes)}`)
    if (kpis.meetings.booked > 0) month.push(`booked ${kpis.meetings.booked} ${kpis.meetings.booked === 1 ? 'meeting' : 'meetings'}`)
    if (kpis.briefOnTime.total > 0) month.push(`briefings on time ${kpis.briefOnTime.onTime}/${kpis.briefOnTime.total}`)
    if (kpis.followUps && kpis.followUps.total > 0) month.push(`closed ${kpis.followUps.closed} of ${kpis.followUps.total} follow-ups`)
  }

  const gap = 'mt-14 sm:mt-16'

  const learned = learnProfile(decidedLog.data?.entries ?? [])
  const briefLine = brief && brief.generatedAt.slice(0, 10) === today ? firstBriefLine(brief.text) : null
  const script = needsScript(pending, pending.length)

  return (
    <div className="pb-6">
      <Handover entries={trimSummaryEntries(entries)} pendingCount={pending.length} briefLine={briefLine} today={today} coveredFromAt={coveredFromAt} />
      <Reveal>
        <Narrative entries={trimSummaryEntries(entries)} pendingCount={pending.length} coveredFromAt={coveredFromAt} />
      </Reveal>

      <Reveal delay={0.1} className="mt-10">
        <BriefingCard text={brief?.text ?? null} label={briefLabel} briefTime={data.settings.briefTime} />
      </Reveal>

      <Reveal delay={0.18} className={gap}>
        <section aria-labelledby="needs-you">
          <SectionHead
            id="needs-you"
            eyebrow="Waiting on your word"
            title="Needs you"
            count={pending.length}
            aside={pending.length > 0 ? <SpeakButton text={script} label="Read me what needs me" /> : undefined}
          />
          <NeedsYou
            approvals={pending}
            account={data.google.email}
            why={why}
            threads={{ lineage, redrafting, order, threadKey }}
            nextAt={nextCheckAt(status ?? null)}
            busy={Boolean(status?.busy)}
          />
        </section>
      </Reveal>

      <div className={`${gap} grid items-start gap-x-12 gap-y-14 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]`}>
        <Reveal delay={0.26}>
          <section aria-labelledby="my-day">
            <SectionHead id="my-day" eyebrow="Today" title="My day" />
            <MyDay meetings={dayMeetings} followUps={followUps} timezone={tz} />
          </section>
        </Reveal>

        <Reveal delay={0.34}>
          <section aria-labelledby="set-aside">
            <SectionHead id="set-aside" eyebrow="Without bothering you" title="Set aside for you" />
            <SetAside days={days} decided={decided} />
          </section>
        </Reveal>
      </div>

      {month.length > 0 && kpis && (
        <Reveal delay={0.42} className="mt-14 border-t border-line pt-6">
          <p className="max-w-3xl font-reading text-[19px] leading-snug text-ink-soft">
            <span className="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ink-faint">Last {kpis.days} days</span>
            <br />
            {month.join(' · ')}
          </p>
        </Reveal>
      )}

      <Reveal delay={0.5} className="mt-10">
        <LearningTeaser approved={learned.approved} total={learned.total} editedCount={learned.editedCount} />
      </Reveal>
    </div>
  )
}
