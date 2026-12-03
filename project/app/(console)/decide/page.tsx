import DecideQueue from '@/components/decide-queue'
import { ErrorNotice } from '@/components/dashboard'
import { getAudit, getState, getStatus } from '@/lib/api'
import { approvalWhy, decidedEntries, stampLabel, todayIn } from '@/lib/narrate'
import { nextCheckAt } from '@/lib/plans'
import { buildThreads } from '@/lib/thread'

export const metadata = { title: 'Decide' }

export default async function DecidePage({ searchParams }: { searchParams: Promise<{ session?: string }> }) {
  const { session } = await searchParams
  const [{ data, error }, { data: status }, audit, triage, guard, decidedLog] = await Promise.all([
    getState(),
    getStatus(),
    getAudit({ limit: 500 }),
    getAudit({ limit: 500, event: 'triage' }),
    getAudit({ limit: 300, event: 'guardrail_escalation' }),
    getAudit({ limit: 300, event: 'approval_decided' }),
  ])
  if (!data) return <ErrorNotice>{error}</ErrorNotice>

  const pending = data.approvals.filter((a) => a.status === 'pending')
  const sending = data.approvals.filter((a) => a.status === 'approving')
  const why = approvalWhy(data.approvals, triage.data?.entries ?? [], guard.data?.entries ?? [])

  // Newest decision first; an approval with no decision entry in the log window goes last, with no time.
  const today = todayIn(data.settings.timezone)
  const decidedAt: Record<string, string> = {}
  const order = new Map<string, number>()
  decidedEntries(decidedLog.data?.entries ?? []).forEach((d, i) => {
    if (!(d.approvalId in decidedAt)) {
      decidedAt[d.approvalId] = stampLabel(d.at, today)
      order.set(d.approvalId, i)
    }
  })
  const decided = data.approvals
    .filter((a) => a.status === 'approved' || a.status === 'rejected')
    .sort((x, y) => (order.get(x.id) ?? 1e9) - (order.get(y.id) ?? 1e9))
    .slice(0, 15)

  const n = pending.length
  const { lineage, redrafting, order: threadOrder, threadKey, rewrittenAs, handedBack } = buildThreads(data.approvals, data.requests, audit.data?.entries ?? [])
  // Receipt suffix on a draft you turned down with a note: has my rewrite landed yet?
  const followUp: Record<string, string> = {}
  for (const [id, v] of Object.entries(rewrittenAs)) followUp[id] = handedBack[id] ? 'handed back to you' : `rewritten as v${v}`
  for (const r of redrafting) followUp[r.approvalId] = r.state === 'stalled' ? 'no new version needed' : 'rewriting now'

  return (
    <>
      <header className="mb-9">
        <p className="mb-2 font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-agent">Decide</p>
        <h1 className="font-heading text-[32px] font-medium leading-tight tracking-tight sm:text-[42px]">
          {n > 0 ? `${n} ${n === 1 ? 'thing needs' : 'things need'} you` : "You're all clear"}
        </h1>
        <p className="mt-2 max-w-xl font-reading text-[19px] leading-snug text-ink-soft">
          {n > 0
            ? "I've drafted what I could. Nothing goes out until you say so."
            : "I'll bring you anything new. Nothing is sent without your sign-off."}
        </p>
      </header>

      <div className="max-w-3xl">
        <DecideQueue
          pending={pending}
          sending={sending}
          decided={decided}
          account={data.google.email}
          why={why}
          decidedAt={decidedAt}
          session={session === '1'}
          threads={{ lineage, redrafting, order: threadOrder, threadKey }}
          followUp={followUp}
          nextAt={nextCheckAt(status ?? null)}
          busy={Boolean(status?.busy)}
        />
      </div>
    </>
  )
}
