import ActivityRail from '@/components/activity-rail'
import AppSidebar from '@/components/app-sidebar'
import CommandBar from '@/components/command-bar'
import LiveRefresh from '@/components/live-refresh'
import ShoulderTap from '@/components/shoulder-tap'
import StatusStrip from '@/components/status-strip'
import { ThreadProvider } from '@/components/thread-context'
import { getAudit, getState, getStatus } from '@/lib/api'
import { narrate, todayIn, trimSummaryEntries, type Line } from '@/lib/narrate'
import { nowIn, upcomingPlans } from '@/lib/plans'
import { buildThreads, redraftPhrase } from '@/lib/thread'

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const [state, statusRes, audit] = await Promise.all([getState(), getStatus(), getAudit({ limit: 300 })])
  const data = state.data
  const offline = !data // offline = the state call itself failed
  const status = statusRes.data ?? null // an older backend may not have /status: treat as unknown
  const pending = data ? data.approvals.filter((a) => a.status === 'pending').length : 0

  const ctx = { requests: data?.requests ?? [], approvals: data?.approvals ?? [], meetings: data?.meetings ?? [] }
  const entries = audit.data?.entries ?? []
  const lines = entries.slice(0, 60).map((e) => narrate(e, ctx)).filter((l): l is Line => l !== null)

  // Live desk ticker: what I've touched since the last finished run (audit times and lastPollAt are both the principal's clock).
  const runStart = status?.lastPollAt ? status.lastPollAt.slice(0, 19).replace('T', ' ') : null
  const ticker =
    status?.busy && runStart
      ? entries
          .filter((e) => (e.event === 'triage' || e.event === 'approval_created') && e.at >= runStart)
          .slice(0, 6)
          .map((e) => narrate(e, ctx)?.text)
          .filter((t): t is string => Boolean(t))
      : []

  // Serializable data for the shared client islands (Ask me, tap on the shoulder).
  const pendingItems = data ? data.approvals.filter((a) => a.status === 'pending').map((a) => ({ id: a.id, summary: a.summary, type: a.type })) : []
  const askMeetings = (data?.meetings ?? [])
    .filter((m) => m.day >= 0 && !m.allDay && (m.attendeeEmails?.length ?? 0) > 0)
    .map((m) => ({ id: m.id, title: m.title, day: m.day, start: m.start, attendeeEmails: m.attendeeEmails, allDay: Boolean(m.allDay) }))
  const askFollowUps = (data?.followUps ?? []).filter((f) => !f.done).map((f) => ({ id: f.id, task: f.task }))

  const now = new Date()
  const tz = data?.settings.timezone ?? null
  const today = todayIn(tz)

  // My plans: the real schedule from /status, plus any redrafts waiting for my next check.
  const threads = data ? buildThreads(data.approvals, data.requests, entries) : null
  const queued = threads?.redrafting.filter((r) => r.state !== 'stalled') ?? []
  const plans = upcomingPlans({
    status,
    briefTime: data?.settings.briefTime ?? null,
    timezone: tz,
    briefGeneratedAt: data?.brief?.generatedAt ?? null,
    meetings: data?.meetings ?? [],
    redrafting: queued,
    today,
  })
  const nextRewrite = queued.length === 1 ? redraftPhrase(queued[0]) : queued.length > 1 ? `${queued.length} drafts` : null
  const lastPoll =
    status?.lastPollAt && status.lastPollFetched !== null
      ? { at: status.lastPollAt.slice(0, 19).replace('T', ' '), fetched: status.lastPollFetched }
      : null

  return (
    <ThreadProvider>
    <div className="min-h-screen bg-paper text-ink">
      <LiveRefresh busy={Boolean(status?.busy)} />
      <AppSidebar pendingApprovals={pending} />
      <ShoulderTap pending={pendingItems} />
      <CommandBar meetings={askMeetings} followUps={askFollowUps} pending={pendingItems} entries={trimSummaryEntries(entries)} briefText={data?.brief?.text ?? null} />
      <div className="flex min-h-screen md:ml-[248px]">
        <div className="flex min-w-0 flex-1 flex-col">
          <StatusStrip status={status} pendingCount={pending} offline={offline} serverNow={now.getTime()} ticker={ticker} nextRewrite={nextRewrite} />
          <main className="flex-1 px-4 py-8 sm:px-7 sm:py-10 md:px-10 lg:px-12">
            <div className="mx-auto max-w-[1080px]">{children}</div>
          </main>
          <footer className="px-4 pb-6 text-center text-[12px] text-ink-soft sm:px-7 md:px-10 lg:px-12">
            Nothing is sent or paid without your approval.
          </footer>
        </div>
        <ActivityRail
          lines={lines}
          plans={plans}
          lastPoll={lastPoll}
          today={today}
          yesterday={new Date(Date.parse(`${today}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10)}
          timezone={tz}
          nowLabel={nowIn(tz, now)}
        />
      </div>
    </div>
    </ThreadProvider>
  )
}
