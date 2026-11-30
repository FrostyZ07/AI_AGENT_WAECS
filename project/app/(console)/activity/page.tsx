import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import ActivityTimeline, { type DayGroup, type StoryView } from '@/components/activity/timeline'
import { EmptyState, ErrorNotice, PageHeader } from '@/components/dashboard'
import { getAudit, getState } from '@/lib/api'
import { dayHeading, groupStories, parseAuditTime, relativeTime, STORY_FILTERS, storyCategories, type StoryFilter } from '@/lib/narrate'

export const metadata = { title: 'Activity' }

const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

// Details can hold email-derived text, so the raw log shows only a short preview.
const preview = (d: Record<string, unknown>) => {
  const s = JSON.stringify(d)
  return s.length > 180 ? `${s.slice(0, 180)}…` : s
}

const chip = (active: boolean) =>
  `inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 font-nav text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent ${
    active ? 'border-agent bg-agent text-white' : 'border-line bg-card text-ink-soft hover:bg-card-2'
  }`

export default async function ActivityPage({ searchParams }: { searchParams: Promise<{ filter?: string; event?: string }> }) {
  const q = await searchParams
  const filter = STORY_FILTERS.find((f) => f.key === q.filter)?.key as StoryFilter | undefined
  const event = q.event || undefined

  const [{ data: state, error }, audit, raw] = await Promise.all([getState(), getAudit({ limit: 400 }), getAudit({ limit: 200, event })])
  if (!state) return <ErrorNotice>{error}</ErrorNotice>
  if (!audit.data) return <ErrorNotice>{audit.error}</ErrorNotice>

  const ctx = { requests: state.requests, approvals: state.approvals, meetings: state.meetings }
  const all = groupStories(audit.data.entries, ctx)
  const cats = new Map(all.map((s) => [s.key, storyCategories(s, ctx)]))
  const countOf = (k: StoryFilter) => all.filter((s) => cats.get(s.key)?.has(k)).length
  const stories = filter ? all.filter((s) => cats.get(s.key)?.has(filter)) : all

  // "Decided it's routine: reason" — the reason lives on the raw triage entry.
  const reasonById = new Map<number, string>()
  for (const e of audit.data.entries) {
    const r = e.event === 'triage' ? e.details?.reason : undefined
    if (typeof r === 'string' && r.trim()) reasonById.set(e.id, r.trim())
  }

  const now = new Date()
  const today = ymd(now)
  const yesterday = ymd(new Date(now.getTime() - 86_400_000))
  const label = (d: string) => dayHeading(d, today, yesterday)

  const groups: DayGroup[] = []
  for (const s of stories) {
    const view: StoryView = {
      key: s.key,
      headline: s.headline,
      rel: relativeTime(parseAuditTime(s.at), now.getTime()),
      hhmm: s.at.slice(11, 16),
      steps: s.steps.map((l) => (reasonById.has(l.id) ? { ...l, text: `${l.text}: ${reasonById.get(l.id)}` } : l)),
      raw: s.raw,
    }
    const d = s.at.slice(0, 10)
    const g = groups[groups.length - 1]
    if (g && g.label === label(d)) g.stories.push(view)
    else groups.push({ label: label(d), stories: [view] })
  }

  return (
    <>
      <PageHeader
        eyebrow="Activity"
        title="Everything I did"
        description={`The last ${audit.data.entries.length} things I logged, grouped into the stories they belong to.`}
      />

      <nav aria-label="Filter activity" className="mb-6 flex flex-wrap gap-2">
        <Link href="/activity" scroll={false} className={chip(!filter)} aria-current={!filter ? 'page' : undefined}>
          All <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${!filter ? 'bg-white/20' : 'bg-card-2'}`}>{all.length}</span>
        </Link>
        {STORY_FILTERS.map((f) => (
          <Link
            key={f.key}
            href={`/activity?filter=${f.key}`}
            scroll={false}
            className={chip(filter === f.key)}
            aria-current={filter === f.key ? 'page' : undefined}
          >
            {f.label}
            <span className={`rounded-full px-1.5 text-[11px] tabular-nums ${filter === f.key ? 'bg-white/20' : 'bg-card-2'}`}>{countOf(f.key)}</span>
          </Link>
        ))}
      </nav>

      {groups.length === 0 ? (
        <EmptyState message={filter ? 'Nothing in this category yet.' : "I haven't logged anything yet. Check your inbox and I'll start keeping the record."} />
      ) : (
        <ActivityTimeline groups={groups} />
      )}

      <details className="group mt-12 rounded-2xl border border-line bg-card" open={Boolean(event)}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-4 font-mono text-[12px] font-medium uppercase tracking-[0.12em] text-ink-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent">
          <ChevronRight aria-hidden="true" className="size-4 transition-transform group-open:rotate-90" />
          Raw log
          <span className="font-normal normal-case tracking-normal text-ink-faint">· for debugging</span>
        </summary>
        <div className="border-t border-line px-5 pb-5 pt-4">
          <nav aria-label="Filter by event" className="mb-4 flex flex-wrap gap-1.5">
            <Link href={filter ? `/activity?filter=${filter}` : '/activity'} scroll={false} className={`rounded-md px-2 py-1 text-[12px] font-medium ${!event ? 'bg-agent text-white' : 'bg-card-2 text-ink-soft hover:bg-line'}`}>
              All
            </Link>
            {audit.data.events.map((e) => (
              <Link
                key={e}
                href={`/activity?${filter ? `filter=${filter}&` : ''}event=${encodeURIComponent(e)}`}
                scroll={false}
                className={`rounded-md px-2 py-1 font-mono text-[12px] font-medium ${e === event ? 'bg-agent text-white' : 'bg-card-2 text-ink-soft hover:bg-line'}`}
                aria-current={e === event ? 'page' : undefined}
              >
                {e}
              </Link>
            ))}
          </nav>
          {!raw.data || raw.data.entries.length === 0 ? (
            <EmptyState message="No entries." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead>
                  <tr className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-soft">
                    <th className="py-2 pr-4 font-semibold">Time</th>
                    <th className="py-2 pr-4 font-semibold">Event</th>
                    <th className="py-2 font-semibold">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {raw.data.entries.map((e) => (
                    <tr key={e.id} className="align-top">
                      <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-[12px] tabular-nums text-ink-soft">{e.at}</td>
                      <td className="whitespace-nowrap py-2.5 pr-4 font-medium text-ink">{e.event}</td>
                      <td className="break-all py-2.5 font-mono text-[12px] text-ink-soft">{preview(e.details)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </details>
    </>
  )
}
