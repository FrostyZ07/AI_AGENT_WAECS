import { Inbox } from 'lucide-react'
import { processInboxAction } from '@/app/actions'
import ActionButton from '@/components/action-button'
import { EmptyState, ErrorNotice, PageHeader } from '@/components/dashboard'
import InboxList, { type InboxRow } from '@/components/inbox/inbox-list'
import Reveal from '@/components/stagger'
import { getAudit, getState } from '@/lib/api'
import { firstName, inboxVerdict, skippedOnDay, triageReasons } from '@/lib/narrate'

export const metadata = { title: 'Inbox' }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export default async function InboxPage() {
  const [{ data, error }, triage, skipped] = await Promise.all([
    getState(),
    getAudit({ event: 'triage', limit: 300 }),
    getAudit({ event: 'mail_skipped', limit: 300 }),
  ])
  if (!data) return <ErrorNotice>{error}</ErrorNotice>

  const { requests, approvals } = data
  const reasons = triageReasons(triage.data?.entries ?? [])
  const setAside = skipped.data ? skippedOnDay(skipped.data.entries, ymd(new Date())) : 0
  const waitingOnMe = requests.filter((r) => !r.processed).length

  const rows: InboxRow[] = requests.map((r) => {
    const v = inboxVerdict(r, approvals)
    return {
      id: r.id,
      name: firstName(r.from),
      subject: r.subject,
      when: `${r.receivedOn ? `${r.receivedOn} ` : ''}${r.receivedAt}`,
      kind: r.kind,
      label: v.label,
      tone: v.tone,
      group: v.group,
      reason: r.processed ? reasons[r.id] : undefined,
    }
  })

  return (
    <>
      <PageHeader
        eyebrow="Inbox"
        title="What came in"
        description={
          requests.length === 0
            ? "Nothing has come in yet. Ask me to check and I'll read what's there."
            : `${requests.length} ${requests.length === 1 ? 'message' : 'messages'} I've picked up${waitingOnMe ? `, ${waitingOnMe} still waiting for me to read` : ''}.`
        }
        action={
          <ActionButton
            action={processInboxAction}
            label={waitingOnMe > 0 ? `Check inbox (${waitingOnMe})` : 'Check inbox'}
            pendingLabel="Reading…"
            icon={<Inbox className="size-4" />}
          />
        }
      />

      {setAside > 0 && (
        <Reveal index={0} className="mb-5 rounded-2xl border border-line bg-card-2 px-4 py-3 font-reading text-[17px] text-ink-soft">
          Today I set aside <strong className="font-semibold text-ink">{setAside}</strong>{' '}
          {setAside === 1 ? 'newsletter or no-reply email' : 'newsletters and no-reply emails'} so they didn&apos;t reach you.
        </Reveal>
      )}

      {requests.length === 0 ? <EmptyState message='No requests yet. Click "Check inbox" to fetch mail.' /> : <InboxList rows={rows} />}
    </>
  )
}
