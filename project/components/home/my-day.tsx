'use client'

import { Fragment, useEffect, useState, useTransition } from 'react'
import { Check, FileSearch, Users } from 'lucide-react'
import { completeFollowUpAction, prepMeetingAction } from '@/app/actions'
import ActionButton from '@/components/action-button'
import { formatTime } from '@/lib/format'

export type DayMeeting = {
  id: string
  title: string
  start: string // HH:MM
  end: string
  attendees: string[]
  allDay: boolean
  canPrep: boolean
  prepAt: string | null // set only when a real AI prep note exists
  prepNote: string | null
  docs: number
}
export type DayFollowUp = { id: string; task: string; owner: string; due: string; overdue: boolean }

const mins = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

// Minutes since midnight in the principal's timezone (falls back to this browser's clock).
function nowMinutes(tz: string): number {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date())
    const get = (t: string) => Number(parts.find((p) => p.type === t)?.value)
    const v = get('hour') * 60 + get('minute')
    if (Number.isFinite(v)) return v
  } catch {}
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}

const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
function inLabel(diff: number) {
  if (diff < 60) return `${diff} min`
  const h = Math.floor(diff / 60)
  const m = diff % 60
  return m ? `${h}h ${m}m` : `${h}h`
}

function FollowDone({ id }: { id: string }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  return (
    <span className="shrink-0">
      <button
        type="button"
        disabled={pending}
        aria-label="Mark done"
        title="Mark done"
        onClick={() => start(async () => setError(await completeFollowUpAction(id)))}
        className="grid size-9 place-items-center rounded-full border border-line-strong text-ink-soft transition hover:border-ok hover:bg-ok-soft hover:text-ok focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent disabled:opacity-60"
      >
        <Check aria-hidden="true" className="size-4" strokeWidth={2.2} />
      </button>
      {error && (
        <span role="alert" className="mt-1 block max-w-[140px] text-[12px] text-danger">
          {error}
        </span>
      )}
    </span>
  )
}

// Today as a vertical timeline with a live "now" line, plus the follow-ups I'm tracking.
export default function MyDay({ meetings, followUps, timezone }: { meetings: DayMeeting[]; followUps: DayFollowUp[]; timezone: string }) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const tick = () => setNow(nowMinutes(timezone))
    tick()
    const id = window.setInterval(tick, 30_000)
    return () => window.clearInterval(id)
  }, [timezone])

  const allDay = meetings.filter((m) => m.allDay)
  const timed = meetings.filter((m) => !m.allDay).sort((a, b) => a.start.localeCompare(b.start))
  const markerAt = now === null ? -1 : timed.findIndex((m) => mins(m.start) > now) // first meeting still ahead
  const markerIndex = now === null ? -1 : markerAt === -1 ? timed.length : markerAt
  const next = markerAt >= 0 ? timed[markerAt] : null
  const nextIn = next && now !== null ? mins(next.start) - now : null
  const openFollowUps = [...followUps].sort((a, b) => Number(b.overdue) - Number(a.overdue))

  const marker =
    now === null ? null : (
      <li key="now" aria-label={`Now, ${hhmm(now)}`} className="relative -ml-[7px] flex items-center gap-3 py-1 text-agent">
        <span className="size-3.5 shrink-0 rounded-full bg-agent animate-breathe" />
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em]">Now · {formatTime(hhmm(now))}</span>
        <span aria-hidden="true" className="h-px flex-1 bg-agent/50" />
      </li>
    )

  return (
    <div>
      {next && nextIn !== null && (
        <p className="mb-5 inline-flex flex-wrap items-center gap-x-2 gap-y-1 rounded-full bg-agent-soft px-3.5 py-1.5 text-[13px] text-agent">
          <span className="font-semibold">
            {next.title} in {inLabel(nextIn)}
          </span>
          <span className="text-ink-soft">· {next.prepAt ? 'prep is ready' : 'not prepared yet'}</span>
        </p>
      )}

      {allDay.length > 0 && (
        <ul className="mb-4 flex flex-wrap gap-2">
          {allDay.map((m) => (
            <li key={m.id} className="rounded-full border border-line bg-card px-3 py-1 text-[13px] text-ink-soft">
              <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-ink-faint">All day</span> · {m.title}
            </li>
          ))}
        </ul>
      )}

      {timed.length === 0 && allDay.length === 0 ? (
        <p className="font-reading text-[19px] text-ink-soft">Nothing on your calendar today.</p>
      ) : (
        <ol className="ml-[7px] space-y-1 border-l border-line-strong pl-6">
          {timed.map((m, i) => {
            const startM = mins(m.start)
            const endM = mins(m.end)
            const past = now !== null && endM <= now
            const live = now !== null && startM <= now && now < endM
            return (
              <Fragment key={m.id}>
                {markerIndex === i && marker}
                <li className={`relative py-3 ${past ? 'opacity-55' : ''}`}>
                  <span
                    aria-hidden="true"
                    className={`absolute -left-[31px] top-[1.15rem] size-2.5 rounded-full border-2 border-paper ${live ? 'bg-agent' : past ? 'bg-line-strong' : 'bg-ink-faint'}`}
                  />
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <span className="font-mono text-[13px] tabular-nums text-ink-soft">
                      {formatTime(m.start)} – {formatTime(m.end)}
                    </span>
                    {live && <span className="rounded bg-agent px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-white">happening now</span>}
                  </div>
                  <h3 className="mt-0.5 font-heading text-[20px] font-medium leading-snug tracking-tight text-ink wrap-anywhere">{m.title}</h3>
                  {m.attendees.length > 0 && (
                    <p className="mt-1 flex items-start gap-1.5 text-[13px] text-ink-soft wrap-anywhere">
                      <Users aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                      {m.attendees.join(', ')}
                    </p>
                  )}
                  {!past && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {m.prepAt ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-agent-soft px-2.5 py-1 text-[12px] font-medium text-agent">
                          <Check aria-hidden="true" className="size-3" strokeWidth={2.5} />
                          Prep ready{m.docs > 0 ? ` · ${m.docs} ${m.docs === 1 ? 'doc' : 'docs'}` : ''}
                        </span>
                      ) : null}
                      {m.canPrep && (
                        <ActionButton
                          action={prepMeetingAction.bind(null, m.id)}
                          label={m.prepAt ? 'Refresh prep' : 'Prepare'}
                          pendingLabel="Preparing…"
                          icon={<FileSearch className="size-3.5" />}
                          variant="secondary"
                        />
                      )}
                    </div>
                  )}
                  {!past && m.prepAt && m.prepNote && (
                    <details className="group mt-2">
                      <summary className="cursor-pointer select-none text-[13px] font-medium text-agent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent">
                        Read my prep note
                      </summary>
                      <p className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-lg border border-line bg-card-2 px-3.5 py-3 font-reading text-[16px] leading-relaxed text-ink-soft">
                        {m.prepNote}
                      </p>
                    </details>
                  )}
                </li>
              </Fragment>
            )
          })}
          {markerIndex === timed.length && timed.length > 0 && marker}
        </ol>
      )}

      <div className="mt-8 border-t border-line pt-6">
        <p className="mb-3 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ink-faint">Follow-ups I&apos;m tracking · {openFollowUps.length}</p>
        {openFollowUps.length === 0 ? (
          <p className="font-reading text-[18px] text-ink-soft">No open follow-ups.</p>
        ) : (
          <ul className="space-y-3">
            {openFollowUps.map((f) => (
              <li key={f.id} className="flex items-center gap-3">
                <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${f.overdue ? 'bg-danger' : 'bg-agent'}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] leading-snug text-ink wrap-anywhere">{f.task}</p>
                  <p className="text-[12px] text-ink-soft">
                    {f.owner} · {f.overdue ? <span className="font-medium text-danger">Overdue</span> : <>Due {f.due}</>}
                  </p>
                </div>
                <FollowDone id={f.id} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
