'use client'

import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Check, Link2, Plus, X } from 'lucide-react'
import { disconnectGoogleAction, saveSettingsAction } from '@/app/actions'
import { linkButtonClass } from '@/components/action-button'
import { Panel, Pill, SectionHeading } from '@/components/dashboard'
import Reveal from '@/components/stagger'
import type { Settings, State } from '@/lib/api'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] // index = API value (0 = Monday)

// An inline field sits inside a sentence: serif, teal, underlined like a form line on paper.
const field =
  'mx-1 inline-block rounded-md border-0 border-b-2 border-agent/40 bg-agent-soft/60 px-1.5 py-0.5 text-center font-heading text-agent outline-none transition focus:border-agent focus:bg-agent-soft'
const sentence = 'font-reading text-[20px] leading-[2.3] text-ink sm:text-[22px]'

const clamp = (n: number, lo: number, hi: number, fallback: number) => (Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : fallback)
const uniq = (xs: string[]) => [...new Set(xs)]

function ChipsInput({ label, value, onChange, placeholder, normalize }: { label: string; value: string[]; onChange: (v: string[]) => void; placeholder: string; normalize: (s: string) => string }) {
  const [draft, setDraft] = useState('')
  const add = () => {
    const parts = draft.split(/[,\s]+/).map(normalize).filter(Boolean)
    if (parts.length) onChange(uniq([...value, ...parts]))
    setDraft('')
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 align-middle">
      {value.map((v) => (
        <span key={v} className="inline-flex items-center gap-1 rounded-full bg-agent-soft py-0.5 pl-3 pr-1 font-nav text-[14px] font-medium text-agent">
          {v}
          <button
            type="button"
            aria-label={`Remove ${v}`}
            onClick={() => onChange(value.filter((x) => x !== v))}
            className="grid size-5 place-items-center rounded-full hover:bg-agent/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
          >
            <X aria-hidden="true" className="size-3" strokeWidth={2.4} />
          </button>
        </span>
      ))}
      <span className="inline-flex items-center rounded-full border border-dashed border-line-strong bg-card pl-3 pr-1 focus-within:border-agent">
        <input
          aria-label={label}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              add()
            }
          }}
          onBlur={add}
          className="w-28 bg-transparent py-0.5 font-nav text-[14px] text-ink outline-none placeholder:text-ink-faint"
        />
        <button type="button" aria-label={`Add to ${label}`} onClick={add} className="grid size-6 place-items-center rounded-full text-agent hover:bg-agent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent">
          <Plus aria-hidden="true" className="size-3.5" strokeWidth={2.4} />
        </button>
      </span>
    </span>
  )
}

function Num({ label, value, onChange, min, max }: { label: string; value: number | string; onChange: (v: string) => void; min: number; max: number }) {
  return (
    <input
      type="number"
      inputMode="numeric"
      aria-label={label}
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => onChange(String(clamp(Number(value), min, max, min)))}
      className={field}
      style={{ width: `${Math.max(String(value).length, 2) + 3}ch` }}
    />
  )
}

export default function SettingsForm({
  initial,
  google,
  connectUrl,
  notice,
}: {
  initial: Settings
  google: State['google']
  connectUrl: string
  notice?: string
}) {
  const reduce = useReducedMotion()
  const [start, setStart] = useState(initial.workingHours.start)
  const [end, setEnd] = useState(initial.workingHours.end)
  const [keywords, setKeywords] = useState(initial.sensitiveKeywords)
  const [templates, setTemplates] = useState(initial.replyTemplates.join('\n'))
  const [timezone, setTimezone] = useState(initial.timezone)
  const [briefTime, setBriefTime] = useState(initial.briefTime)
  const [pollMinutes, setPollMinutes] = useState(String(initial.pollMinutes))
  const [reminderMinutes, setReminderMinutes] = useState(String(initial.reminderMinutes))
  const [domains, setDomains] = useState(initial.attendeeAllowDomains)
  const [alerts, setAlerts] = useState(initial.escalationAlerts)
  const [workingDays, setWorkingDays] = useState<number[]>(initial.workingDays ?? [0, 1, 2, 3, 4])
  const [minNotice, setMinNotice] = useState(String(initial.minNoticeMinutes ?? 120))
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [disconnecting, setDisconnecting] = useState(false)

  const toggleDay = (d: number) => setWorkingDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b)))

  // The exact payload the API gets; also what "dirty" is measured against.
  const build = (): Settings => ({
    workingHours: { start, end },
    sensitiveKeywords: keywords,
    replyTemplates: templates.split('\n').map((x) => x.trim()).filter(Boolean),
    timezone: timezone.trim(),
    briefTime,
    pollMinutes: clamp(Number(pollMinutes), 5, 240, 10),
    attendeeAllowDomains: domains,
    reminderMinutes: clamp(Number(reminderMinutes), 0, 1440, 0),
    escalationAlerts: alerts,
    workingDays,
    minNoticeMinutes: clamp(Number(minNotice), 0, 1440, 120),
  })
  const [baseline, setBaseline] = useState(() => JSON.stringify(build()))
  const current = build()
  const dirty = JSON.stringify(current) !== baseline
  const showSaved = status?.ok && !dirty
  const showBar = dirty || Boolean(status && (!status.ok || showSaved))

  async function save() {
    setSaving(true)
    const err = await saveSettingsAction(current)
    setSaving(false)
    if (err) {
      setStatus({ ok: false, text: err })
      return
    }
    setBaseline(JSON.stringify(current))
    setStatus({ ok: true, text: "Saved. I'll follow this from my next run." })
    setTimeout(() => setStatus((s) => (s?.ok ? null : s)), 3500)
  }

  const time = (label: string, value: string, set: (v: string) => void) => (
    <input type="time" aria-label={label} value={value} onChange={(e) => set(e.target.value)} className={`${field} w-[7.5ch] min-w-[8.5rem]`} />
  )

  return (
    <form
      className="space-y-6 pb-24"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      {notice && (
        <p role="status" className="rounded-2xl border border-line bg-card-2 px-4 py-3 text-[14px] text-ink">
          {notice}
        </p>
      )}

      <Reveal index={0}>
        <Panel aria-labelledby="rules-heading">
          <h2 id="rules-heading" className="mb-2 font-heading text-[22px] font-medium tracking-tight">My standing rules</h2>
          <div className="divide-y divide-line">
            <p className={`${sentence} py-3 first:pt-0`}>
              I check your inbox every <Num label="Inbox check interval in minutes" value={pollMinutes} onChange={setPollMinutes} min={5} max={240} /> minutes.
            </p>
            <p className={`${sentence} py-3`}>
              I write your briefing at {time('Briefing time', briefTime, setBriefTime)} (
              <input
                aria-label="Time zone (IANA name)"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className={`${field} text-[18px]`}
                style={{ width: `${Math.max(timezone.length, 8) + 3}ch`, maxWidth: '100%' }}
              />
              ).
            </p>
            <div className={`${sentence} py-3`}>
              I work{' '}
              <span role="group" aria-label="Working days" className="inline-flex flex-wrap gap-1 align-middle">
                {DAYS.map((name, d) => {
                  const on = workingDays.includes(d)
                  return (
                    <button
                      key={name}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleDay(d)}
                      className={`min-h-8 rounded-full border px-2.5 font-nav text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent ${
                        on ? 'border-agent bg-agent text-white' : 'border-line bg-card text-ink-faint hover:bg-card-2'
                      }`}
                    >
                      {name}
                    </button>
                  )
                })}
              </span>{' '}
              between {time('Working hours start', start, setStart)} and {time('Working hours end', end, setEnd)}.
            </div>
            <div className={`${sentence} py-3`}>
              I always stop and ask you before anything mentioning{' '}
              <ChipsInput label="Sensitive keywords" value={keywords} onChange={setKeywords} placeholder="add a word" normalize={(s) => s.trim().toLowerCase()} />
              .
            </div>
            <div className={`${sentence} py-3`}>
              I only invite people from{' '}
              <ChipsInput label="Allowed invite domains" value={domains} onChange={setDomains} placeholder="company.com" normalize={(s) => s.trim().toLowerCase().replace(/^@/, '')} />
              {domains.length === 0 && <span className="text-[16px] text-ink-faint"> (for now: only people already on the thread, and you)</span>}.
            </div>
            <p className={`${sentence} py-3`}>
              I give at least <Num label="Minimum notice in minutes" value={minNotice} onChange={setMinNotice} min={0} max={1440} /> minutes notice before proposing a meeting.
            </p>
            <p className={`${sentence} py-3`}>
              I remind you <Num label="Reminder minutes before meetings" value={reminderMinutes} onChange={setReminderMinutes} min={0} max={1440} /> minutes before meetings.
            </p>
            <div className={`${sentence} flex flex-wrap items-center gap-x-3 py-3 last:pb-0`}>
              <span>I alert you by email when I escalate:</span>
              <button
                type="button"
                role="switch"
                aria-checked={alerts}
                aria-label="Email alerts when I escalate"
                onClick={() => setAlerts((a) => !a)}
                className={`relative h-7 w-12 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent focus-visible:ring-offset-2 focus-visible:ring-offset-card ${alerts ? 'bg-agent' : 'bg-line-strong'}`}
              >
                <span className={`absolute left-0.5 top-0.5 size-6 rounded-full bg-white shadow transition-transform ${alerts ? 'translate-x-5' : ''}`} />
              </button>
              <span className="font-nav text-[14px] text-ink-soft">{alerts ? 'On: sender and subject only, never the message.' : 'Off'}</span>
            </div>
          </div>
        </Panel>
      </Reveal>

      <Reveal index={1}>
        <Panel aria-labelledby="words-heading">
          <h2 id="words-heading" className="font-heading text-[22px] font-medium tracking-tight">How I word replies</h2>
          <p className="mt-1 text-[13px] text-ink-soft">Phrases I draw on when I draft for you. One per line.</p>
          <textarea
            aria-labelledby="words-heading"
            rows={5}
            value={templates}
            onChange={(e) => setTemplates(e.target.value)}
            className="mt-3 w-full rounded-xl border border-line bg-paper px-4 py-3 font-reading text-[17px] leading-relaxed text-ink outline-none transition focus:border-agent focus:ring-2 focus:ring-agent/20"
          />
        </Panel>
      </Reveal>

      <Reveal index={2}>
        <Panel aria-labelledby="google-heading">
          <div className="flex items-center justify-between gap-3">
            <SectionHeading icon={Link2} title="Google account" id="google-heading" />
            {google.connected ? <Pill tone="success">Connected</Pill> : <Pill tone="warning">Not connected</Pill>}
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 text-[15px] text-ink-soft">
              {google.connected ? (
                <>
                  I&apos;m reading mail and your calendar as <span className="break-all font-medium text-ink">{google.email}</span>.
                </>
              ) : (
                "Connect Google so I can read your mail and manage your calendar. Until then I can't see anything."
              )}
            </p>
            <div className="flex items-center gap-2">
              <a href={connectUrl} className={linkButtonClass(google.connected ? 'secondary' : 'primary')}>
                {google.connected ? 'Reconnect' : 'Connect Google'}
              </a>
              {google.connected && (
                <button
                  type="button"
                  disabled={disconnecting}
                  className={linkButtonClass('secondary')}
                  onClick={async () => {
                    if (!window.confirm('Disconnect Google? I will stop reading mail and managing your calendar until you reconnect.')) return
                    setDisconnecting(true)
                    const err = await disconnectGoogleAction()
                    setDisconnecting(false)
                    setStatus(err ? { ok: false, text: err } : { ok: true, text: 'Google disconnected.' })
                  }}
                >
                  {disconnecting ? 'Disconnecting…' : 'Disconnect'}
                </button>
              )}
            </div>
          </div>
          <p className="mt-3 text-[12px] text-ink-soft">
            Meeting prep reads (never changes) your Google Drive. If you connected before Drive access was added, click Reconnect once and approve it.
          </p>
        </Panel>
      </Reveal>

      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 md:pl-[264px]">
        <AnimatePresence>
          {showBar && (
            <motion.div
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="pointer-events-auto flex w-full max-w-xl items-center justify-between gap-3 rounded-2xl border border-line-strong bg-card px-4 py-3 shadow-[0_12px_32px_-8px_rgb(19_78_74/0.30)]"
            >
              {status && !status.ok ? (
                <p role="alert" className="min-w-0 text-[13px] text-danger">{status.text}</p>
              ) : showSaved ? (
                <p role="status" className="inline-flex items-center gap-1.5 font-nav text-[14px] font-medium text-ok">
                  <Check aria-hidden="true" className="size-4" strokeWidth={2.4} />
                  {status?.text}
                </p>
              ) : (
                <p className="font-reading text-[16px] text-ink-soft">You&apos;ve changed my rules.</p>
              )}
              {dirty && (
                <button type="submit" disabled={saving} className={`${linkButtonClass('primary')} shrink-0`}>
                  {saving ? 'Saving…' : 'Save how I work'}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </form>
  )
}
