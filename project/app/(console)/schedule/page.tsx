import { CalendarClock, CheckCircle2, Clock3, Users } from 'lucide-react'
import { EmptyState, ErrorNotice, PageHeader } from '@/components/dashboard'
import MeetingPrep from '@/components/meeting-prep'
import Reveal from '@/components/stagger'
import { getState } from '@/lib/api'
import { formatTime } from '@/lib/format'

export const metadata = { title: 'Schedule' }

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

function heading(offset: number): { title: string; sub: string } {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  const sub = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  return { title: offset === 0 ? 'Today' : offset === 1 ? 'Tomorrow' : WEEKDAYS[d.getDay()], sub }
}

export default async function SchedulePage() {
  const { data, error } = await getState()
  if (!data) return <ErrorNotice>{error}</ErrorNotice>

  const { meetings, settings } = data
  const days = [...new Set(meetings.map((m) => m.day))].sort((a, b) => a - b)
  let n = 0

  return (
    <>
      <PageHeader
        eyebrow="Schedule"
        title="Your days, prepared"
        description="Your calendar, and what I've done to get you ready for it."
      />

      <p className="mb-8 flex items-start gap-2.5 rounded-2xl border border-line bg-card-2 px-4 py-3 font-reading text-[17px] leading-snug text-ink-soft">
        <Clock3 aria-hidden="true" className="mt-1 size-4 shrink-0 text-agent" strokeWidth={1.8} />
        <span>
          I prepare today&apos;s and tomorrow&apos;s meetings each morning at{' '}
          <strong className="font-semibold text-ink">{settings.briefTime}</strong>. For anything further out, press Prepare on the meeting.
        </span>
      </p>

      {days.length === 0 ? (
        <EmptyState message="No meetings on your calendar." />
      ) : (
        <div className="space-y-10">
          {days.map((d) => {
            const h = heading(d)
            const items = meetings.filter((m) => m.day === d).sort((a, b) => (a.allDay === b.allDay ? a.start.localeCompare(b.start) : a.allDay ? -1 : 1))
            return (
              <section key={d} aria-label={h.title}>
                <Reveal index={n++} className="mb-4 flex items-baseline gap-3">
                  <h2 className="font-heading text-[26px] font-medium tracking-tight">{h.title}</h2>
                  <span className="font-mono text-[12px] uppercase tracking-[0.1em] text-ink-faint">{h.sub}</span>
                  <span className="text-[13px] text-ink-soft">
                    · {items.length} {items.length === 1 ? 'meeting' : 'meetings'}
                  </span>
                </Reveal>
                <ol className="relative space-y-3 before:absolute before:bottom-3 before:left-[99px] before:top-3 before:hidden before:w-px before:bg-line-strong sm:before:block">
                  {items.map((m) => {
                    const canPrep = !m.allDay && (m.attendeeEmails?.length ?? 0) > 0
                    return (
                      <Reveal as="li" key={m.id} index={n++} className="relative flex gap-3 sm:gap-6">
                        <div className="w-[64px] shrink-0 pt-4 text-right font-mono text-[12px] leading-5 tabular-nums text-ink-soft sm:w-[70px]">
                          {m.allDay ? (
                            <span className="font-nav text-[12px] font-medium">All day</span>
                          ) : (
                            <>
                              <span className="block text-[13px] font-medium text-ink">{formatTime(m.start)}</span>
                              <span className="block text-ink-faint">{formatTime(m.end)}</span>
                            </>
                          )}
                        </div>
                        <span aria-hidden="true" className="relative z-10 mt-5 hidden size-2.5 shrink-0 rounded-full border-2 border-agent bg-paper sm:block" />
                        <article className="min-w-0 flex-1 rounded-2xl border border-line bg-card p-4 shadow-[0_1px_2px_rgb(19_78_74/0.04)] sm:p-5">
                          <h3 className="font-heading text-[19px] font-medium leading-snug tracking-tight">{m.title}</h3>
                          {m.attendees.length > 0 && (
                            <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-soft">
                              <Users aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.8} />
                              <span className="min-w-0 truncate">{m.attendees.join(', ')}</span>
                            </p>
                          )}
                          {m.prepAt ? (
                            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-agent-soft px-2.5 py-1 font-nav text-[12.5px] font-medium text-agent">
                              <CheckCircle2 aria-hidden="true" className="size-3.5" strokeWidth={2} />
                              Prep ready · written {m.prepAt}
                            </p>
                          ) : canPrep ? (
                            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-card-2 px-2.5 py-1 font-nav text-[12.5px] font-medium text-ink-soft">
                              <CalendarClock aria-hidden="true" className="size-3.5" strokeWidth={2} />
                              Not prepared yet
                            </p>
                          ) : null}
                          <MeetingPrep m={m} />
                        </article>
                      </Reveal>
                    )
                  })}
                </ol>
              </section>
            )
          })}
        </div>
      )}
    </>
  )
}
