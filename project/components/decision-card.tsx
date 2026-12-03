'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { CalendarDays, Check, ChevronDown, CircleHelp, IndianRupee, Mail, Plane, ShieldAlert, Undo2, X, type LucideIcon } from 'lucide-react'
import { decideApprovalAction } from '@/app/actions'
import { linkButtonClass } from '@/components/action-button'
import RedraftStub from '@/components/redraft-stub'
import { useThreadHover } from '@/components/thread-context'
import { startCheck } from '@/lib/check-inbox'
import { formatTime } from '@/lib/format'
import { firstName } from '@/lib/narrate'
import type { Lineage } from '@/lib/thread'
import type { Approval, ApprovalType } from '@/lib/types'

/** Sent when a decision goes through, so the timeline can catch the receipt as it leaves the card. */
export type ThreadMoved = { requestId: string | null; approvalId: string; text: string; tone: 'ok' | 'quiet'; from: { x: number; y: number; w: number; h: number } | null }

function receiptText(a: Approval, approved: boolean): string {
  const who = firstName(a.from)
  const subj = a.subject || a.title || a.summary
  if (!approved) return a.type === 'reply' ? `Dropped the reply to ${who}` : a.type === 'meeting' ? `Dropped the meeting with ${who}` : `Dropped '${subj}'`
  if (a.type === 'reply') return `Sent your reply to ${who}`
  if (a.type === 'meeting') return `Booked '${a.title || subj}'`
  if (a.type === 'review') return `Marked '${subj}' as seen`
  return `Recorded your sign-off on '${subj}'`
}

const flagged: ApprovalType[] = ['payment', 'travel', 'sensitive', 'review']
const typeIcon: Record<ApprovalType, LucideIcon> = {
  payment: IndianRupee,
  travel: Plane,
  sensitive: ShieldAlert,
  review: CircleHelp,
  reply: Mail,
  meeting: CalendarDays,
}
const typeLabel: Record<ApprovalType, string> = {
  reply: 'Reply',
  meeting: 'Meeting',
  payment: 'Payment',
  travel: 'Travel',
  sensitive: 'Sensitive',
  review: 'Needs a look',
}
const field =
  'w-full rounded-lg border border-line-strong bg-paper px-3 py-2 text-[14px] text-ink outline-none transition focus:border-agent focus:ring-2 focus:ring-agent/20'
const monoLabel = 'block font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-ink-faint'

// Opens the mailbox the assistant is connected to, not whichever Google account the browser has first.
// Gmail only takes a number in /u/N/, so the account goes in ?authuser= instead.
const gmail = 'https://mail.google.com/mail/'

// "Name <a@b.com>" -> "a@b.com"
function address(from: string) {
  return from.match(/<([^>]+)>/)?.[1] ?? from.trim()
}

// Gmail's web URLs don't accept API ids, but searching the Message-ID header finds exactly that email.
function gmailMessageUrl(account: string | null | undefined, a: Approval) {
  // in:anywhere so it is still found if archived, trashed or marked spam.
  const q = a.messageId
    ? `in:anywhere rfc822msgid:${a.messageId.replace(/^<|>$/g, '')}`
    : `in:anywhere from:${address(a.from ?? '')}${a.subject ? ` subject:(${a.subject.replace(/["()]/g, ' ')})` : ''}`
  return `${gmail}${account ? `?authuser=${encodeURIComponent(account)}` : ''}#search/${encodeURIComponent(q)}`
}

function gmailComposeUrl(account: string | null | undefined, from: string, subject: string | null | undefined, body: string) {
  const su = /^re:/i.test(subject ?? '') ? subject! : `Re: ${subject ?? ''}`
  const p = new URLSearchParams({ view: 'cm', fs: '1', to: address(from), su, body })
  if (account) p.set('authuser', account)
  return `${gmail}?${p}`
}

const nowHHMM = () => {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// Used only when I have no triage reason or guardrail category for this request.
function whyFallback(type: ApprovalType) {
  switch (type) {
    case 'reply':
      return 'This looks like a routine email, so I drafted an answer for you to check.'
    case 'meeting':
      return 'Someone asked to meet, so I looked for a slot on your calendar.'
    case 'payment':
      return 'It looks like a payment. I never pay on my own, so I am asking you.'
    case 'travel':
      return 'It looks like a travel booking. I never book on my own, so I am asking you.'
    case 'sensitive':
      return 'It looks sensitive, so I held it for you instead of answering.'
    case 'review':
      return 'I could not handle this email on my own.'
  }
}

function Zone({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-1.5 border-t border-line py-4 first:border-t-0 md:grid-cols-[150px_minmax(0,1fr)] md:gap-6">
      <h4 className="font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-ink-faint md:pt-1">{label}</h4>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

export default function DecisionCard({
  a,
  account,
  why,
  decidedAt,
  compact = false,
  onDecided,
  lineage,
  followUp,
  nextAt,
}: {
  a: Approval
  account?: string | null
  why?: string | null
  decidedAt?: string | null // when it was decided, already formatted ("09:14"), for the receipt line
  compact?: boolean
  onDecided?: (status: 'approved' | 'rejected') => void // called once my decision has gone through (the signing session advances on it)
  lineage?: Lineage | null // set when this draft replaced one you turned down with a note
  followUp?: string | null // receipt suffix for a turned-down draft: "rewritten as v2", "rewriting now"
  nextAt?: string | null // my next scheduled check, "10:40", for the redraft stub
}) {
  const reduce = useReducedMotion()
  const router = useRouter()
  const hover = useThreadHover(a.requestId)
  const isFlagged = flagged.includes(a.type)
  const Icon = typeIcon[a.type]
  const open = a.status === 'pending'

  const [draft, setDraft] = useState(a.draft ?? '')
  const [attendees, setAttendees] = useState<string[]>(a.attendees ?? [])
  const [startTime, setStartTime] = useState(a.start ?? '')
  const [endTime, setEndTime] = useState(a.end ?? '')
  const [newGuest, setNewGuest] = useState('')
  const [editing, setEditing] = useState(false)
  const [bodyOpen, setBodyOpen] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [pending, start] = useTransition()
  // Set the moment my decision goes through, so the card collapses before the next refresh lands.
  const [local, setLocal] = useState<{ status: 'approved' | 'rejected'; at: string; note?: string } | null>(null)

  const ref = useRef<HTMLElement>(null)
  const decideRef = useRef<(s: 'approved' | 'rejected') => void>(() => {})

  function addGuest() {
    const g = newGuest.trim()
    if (g && !attendees.includes(g)) setAttendees([...attendees, g])
    setNewGuest('')
    return g && !attendees.includes(g) ? [...attendees, g] : attendees
  }

  function decide(status: 'approved' | 'rejected') {
    setError(null)
    // A guest typed but not yet added still counts: what you see is what gets invited.
    const guests = a.type === 'meeting' && status === 'approved' ? addGuest() : attendees
    start(async () => {
      const edits =
        status === 'rejected'
          ? { note: note.trim() || undefined }
          : a.type === 'reply'
            ? { draft }
            : a.type === 'meeting'
              ? { attendees: guests, start: startTime, end: endTime }
              : undefined
      // Measure before the card collapses: the receipt flies from here into the timeline.
      const box = ref.current?.getBoundingClientRect()
      const err = await decideApprovalAction(a.id, status, edits)
      if (err) setError(err)
      else {
        const reason = status === 'rejected' ? note.trim() : ''
        setLocal({ status, at: nowHHMM(), note: reason || undefined })
        onDecided?.(status)
        if (reason && (a.type === 'reply' || a.type === 'meeting')) {
          // My redraft only happens on an inbox run: start one now instead of leaving you waiting for the next.
          void startCheck(() => router.refresh())
        } else {
          const detail: ThreadMoved = {
            requestId: a.requestId ?? null,
            approvalId: a.id,
            text: receiptText(a, status === 'approved'),
            tone: status === 'approved' ? 'ok' : 'quiet',
            from: box ? { x: box.left, y: box.top, w: box.width, h: Math.min(box.height, 56) } : null,
          }
          window.dispatchEvent(new CustomEvent('ea:thread-moved', { detail }))
        }
      }
    })
  }

  useEffect(() => {
    decideRef.current = decide
  })

  // The Decide page's "A" shortcut asks the focused card to approve itself.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onApprove = () => {
      if (open && !pending && !rejecting) decideRef.current('approved')
    }
    el.addEventListener('decision:approve', onApprove)
    return () => el.removeEventListener('decision:approve', onApprove)
  }, [open, pending, rejecting])

  // The signing session's R and E keys ask the card to open its own "not this" and edit flows.
  const canEditRef = a.type === 'reply' || a.type === 'meeting'
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const onReject = () => {
      if (open && !pending) setRejecting(true)
    }
    const onEdit = () => {
      if (open && !pending && !rejecting && canEditRef) setEditing((v) => !v)
    }
    el.addEventListener('decision:reject', onReject)
    el.addEventListener('decision:edit', onEdit)
    return () => {
      el.removeEventListener('decision:reject', onReject)
      el.removeEventListener('decision:edit', onEdit)
    }
  }, [open, pending, rejecting, canEditRef])

  const finalStatus = a.status === 'approved' || a.status === 'rejected' ? a.status : (local?.status ?? null)
  const finalTime = decidedAt ?? local?.at ?? null

  const accent = isFlagged ? 'border-l-you' : 'border-l-agent'
  const dur = reduce ? 0 : 0.35
  const guestCount = attendees.length

  // ---- receipt (decided) ----
  let receiptEl: React.ReactNode = null
  if (local?.status === 'rejected' && local.note && canEditRef) {
    // Turned down with a reason: I hold the draft's place while I rewrite it. The page's own stub takes over
    // on the next refresh, in the same spot.
    receiptEl = (
      <motion.div key="redraft" ref={ref as React.RefObject<HTMLDivElement>} data-decision layout={!reduce}>
        <RedraftStub requestId={a.requestId} type={a.type as 'reply' | 'meeting'} who={firstName(a.from)} note={local.note} state="queued" nextAt={nextAt} />
      </motion.div>
    )
  } else if (finalStatus) {
    const approved = finalStatus === 'approved'
    const word = !approved
      ? 'Not this'
      : a.type === 'reply'
        ? 'Sent'
        : a.type === 'meeting'
          ? 'Invited'
          : a.type === 'review'
            ? 'Marked handled'
            : 'Signed off'
    const redraft = !approved && (a.type === 'reply' || a.type === 'meeting')
    receiptEl = (
        <motion.article
          key="receipt"
          ref={ref}
          data-decision
          layout={!reduce}
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: dur }}
          onMouseEnter={hover.props.onMouseEnter}
          onMouseLeave={hover.props.onMouseLeave}
          className={`flex min-w-0 items-center gap-3 rounded-xl border px-4 py-3 transition-colors duration-150 ${hover.active ? 'border-agent/40 bg-agent-soft/60' : 'border-line bg-card/70'} ${approved ? '' : 'opacity-80'}`}
        >
          <span className={`grid size-7 shrink-0 place-items-center rounded-full ${approved ? 'bg-ok-soft text-ok' : 'bg-card-2 text-ink-soft'}`}>
            {approved ? <Check aria-hidden="true" className="size-4" strokeWidth={2.4} /> : <Undo2 aria-hidden="true" className="size-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-reading text-[16px] leading-snug text-ink wrap-anywhere">
              <span className="font-semibold">
                {word}
                {finalTime ? ` · ${finalTime}` : ''}
              </span>
              <span className="text-ink-soft"> — {a.subject || a.title || a.summary}</span>
            </p>
            <p className="text-[12px] text-ink-faint">
              {typeLabel[a.type]}
              {a.edited ? ' · edited by you' : ''}
              {followUp ? ` · ${followUp}` : redraft && a.decisionNote ? " · I'll redraft it" : ''}
              {a.decisionNote ? ` · your reason: ${a.decisionNote}` : ''}
            </p>
          </div>
        </motion.article>
    )
  }

  const approveLabel =
    a.type === 'reply' ? 'Approve & send' : a.type === 'meeting' ? 'Approve & invite' : a.type === 'review' ? 'Mark as handled' : 'Sign off'
  const canEdit = a.type === 'reply' || a.type === 'meeting'

  let consequence: string
  if (a.type === 'reply') consequence = `I'll send this reply${account ? ` from ${account}` : ''} in the same Gmail thread.`
  else if (a.type === 'meeting')
    consequence =
      guestCount > 0
        ? `I'll create the invite on your calendar and email ${guestCount} ${guestCount === 1 ? 'guest' : 'guests'}.`
        : "I'll add it to your calendar. There are no guests to email."
  else if (a.type === 'review') consequence = "I'll mark this as handled. Nothing is sent."
  else consequence = "I'll only record your sign-off. I never pay or book anything myself."

  const fullEl = (
    <motion.article
      key="full"
      ref={ref}
      data-decision
      layout={!reduce}
      exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
      transition={{ duration: dur }}
      onMouseEnter={hover.props.onMouseEnter}
      onMouseLeave={hover.props.onMouseLeave}
      className={`min-w-0 overflow-hidden rounded-2xl border border-line border-l-[3px] bg-card shadow-[0_1px_2px_rgb(19_78_74/0.05),0_12px_32px_-16px_rgb(19_78_74/0.18)] outline-2 outline-offset-2 transition-[outline-color] duration-150 ${hover.active ? 'outline outline-agent/30' : 'outline-transparent'} ${accent}`}
    >
      <div className={compact ? 'px-4 py-4 sm:px-5' : 'px-5 py-5 sm:px-7 sm:py-6'}>
        {/* header */}
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl ${isFlagged ? 'bg-you-soft text-you' : 'bg-agent-soft text-agent'}`}>
            <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] font-medium uppercase tracking-[0.12em]">
              <span className={isFlagged ? 'text-you' : 'text-agent'}>{typeLabel[a.type]}</span>
              {isFlagged && <span className="rounded bg-you-soft px-1.5 py-0.5 text-you">needs you</span>}
              {a.status === 'approving' && <span className="rounded bg-warn-soft px-1.5 py-0.5 text-warn">sending now</span>}
              {lineage && (
                <span className="min-w-0 normal-case tracking-normal text-ink-soft wrap-anywhere">
                  <span className="rounded bg-agent-soft px-1.5 py-0.5 font-mono uppercase tracking-[0.12em] text-agent">v{lineage.version}</span>{' '}
                  <span className="font-sans text-[12px] font-normal">{lineage.handedBack ? "couldn't rewrite after you said" : 'rewritten after you said'} &ldquo;{lineage.note.length > 60 ? `${lineage.note.slice(0, 59)}…` : lineage.note}&rdquo;</span>
                </span>
              )}
            </div>
            <h3 className="mt-1 font-heading text-[19px] font-medium leading-snug tracking-tight text-ink wrap-anywhere sm:text-[21px]">{a.summary}</h3>
          </div>
        </div>

        {a.status === 'approving' && (
          <p role="status" className="mt-3 rounded-lg bg-warn-soft px-3 py-2 text-[13px] text-warn">
            This is being sent or booked, or was interrupted. Check Gmail or Calendar before doing anything: it will not be sent again.
          </p>
        )}

        <div className="mt-4">
          {/* 1. what I saw */}
          <Zone label="What I saw">
            {a.from ? (
              <div className="min-w-0 wrap-anywhere">
                <p className="text-[14px] text-ink">
                  <span className="font-medium">{a.from}</span>
                  {a.receivedAt && <span className="text-ink-faint"> · {a.receivedAt}</span>}
                </p>
                <p className="mt-0.5 font-reading text-[17px] leading-snug text-ink">{a.subject || '(no subject)'}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <button
                    type="button"
                    aria-expanded={bodyOpen}
                    onClick={() => setBodyOpen(!bodyOpen)}
                    className="inline-flex min-h-6 items-center gap-1 text-[13px] font-medium text-agent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
                  >
                    <ChevronDown aria-hidden="true" className={`size-3.5 transition-transform ${bodyOpen ? 'rotate-180' : ''}`} />
                    {bodyOpen ? 'Hide the email' : 'Read the email'}
                  </button>
                  <a href={gmailMessageUrl(account, a)} target="_blank" rel="noreferrer" className="text-[13px] text-ink-soft underline decoration-line-strong underline-offset-2 hover:text-ink">
                    Open in Gmail
                  </a>
                </div>
                <AnimatePresence initial={false}>
                  {bodyOpen && (
                    <motion.div
                      initial={reduce ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                      transition={{ duration: dur }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2 max-h-64 overflow-y-auto rounded-lg border border-line bg-card-2 px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap text-ink-soft">
                        {a.body || '(empty)'}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ) : (
              <p className="text-[14px] text-ink-soft">There is no original email attached to this one.</p>
            )}
          </Zone>

          {/* 2. why */}
          <Zone label={isFlagged ? 'Why I held this' : "Why I'm suggesting this"}>
            <p className="font-reading text-[17px] leading-relaxed text-ink">{why || whyFallback(a.type)}</p>
          </Zone>

          {/* 3. what I propose */}
          <Zone label="What I propose">
            {a.type === 'reply' && (
              <div className="space-y-2">
                {editing ? (
                  <label className="block space-y-1.5">
                    <span className={monoLabel}>Reply · edit before sending</span>
                    <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={compact ? 4 : 6} className={`${field} font-reading text-[16px] leading-relaxed`} />
                  </label>
                ) : (
                  <blockquote className="whitespace-pre-wrap rounded-lg border-l-2 border-agent/40 bg-paper px-4 py-3 font-reading text-[17px] leading-relaxed text-ink wrap-anywhere">
                    {draft || 'I have no draft for this one.'}
                  </blockquote>
                )}
                {a.from && (
                  <a
                    href={gmailComposeUrl(account, a.from, a.subject, draft)}
                    target="_blank"
                    rel="noreferrer"
                    title="Opens this draft in Gmail. Sending it there does not close this card: use Not this afterwards."
                    className="inline-block text-[13px] text-ink-soft underline decoration-line-strong underline-offset-2 hover:text-ink"
                  >
                    Edit in Gmail
                  </a>
                )}
              </div>
            )}

            {a.type === 'meeting' && (
              <div className="space-y-3">
                <p className="font-reading text-[19px] leading-snug text-ink">
                  <span className="font-semibold">{a.meetingDate ?? `In ${a.day} days`}</span>
                  {!editing && startTime && endTime && (
                    <span>
                      {' '}
                      · {formatTime(startTime)} to {formatTime(endTime)}
                    </span>
                  )}
                </p>
                {editing && (
                  <div className="flex flex-wrap items-end gap-3">
                    <label className={monoLabel}>
                      Start
                      <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className={`${field} mt-1 w-auto`} />
                    </label>
                    <label className={monoLabel}>
                      End
                      <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className={`${field} mt-1 w-auto`} />
                    </label>
                  </div>
                )}
                <div>
                  <span className={`${monoLabel} mb-1.5`}>Invite · they get an email when you approve</span>
                  <ul className="flex flex-wrap gap-1.5">
                    {attendees.length === 0 && <li className="text-[13px] text-ink-soft">No guests, just your calendar.</li>}
                    {attendees.map((g) => (
                      <li key={g} className={`inline-flex items-center gap-1 rounded-full bg-card-2 py-0.5 pl-3 text-[12px] text-ink-soft ${editing ? 'pr-1' : 'pr-3'}`}>
                        {g}
                        {editing && (
                          <button
                            type="button"
                            aria-label={`Remove ${g}`}
                            onClick={() => setAttendees(attendees.filter((x) => x !== g))}
                            className="grid size-6 place-items-center rounded-full hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
                          >
                            <X aria-hidden="true" className="size-3" />
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                  {editing && (
                    <div className="mt-2 flex gap-2">
                      <input
                        value={newGuest}
                        onChange={(e) => setNewGuest(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault()
                            addGuest()
                          }
                        }}
                        placeholder="Add a guest email"
                        aria-label="Add a guest email"
                        className={field}
                      />
                      <button type="button" onClick={addGuest} className={linkButtonClass('secondary')}>
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {a.type === 'review' && (
              <p className="text-[15px] leading-relaxed text-ink-soft">
                I could not handle this email. Nothing was drafted or sent. Read it above, deal with it in Gmail, then mark it as handled.
              </p>
            )}
            {(a.type === 'payment' || a.type === 'travel' || a.type === 'sensitive') && (
              <p className="text-[15px] leading-relaxed text-ink-soft">
                I have not drafted a reply or done anything about this. It needs your decision; I only record your sign-off.
              </p>
            )}
            {lineage && (
              <p className="mt-2 text-[13px] text-ink-soft">
                <span className="font-medium text-agent">{lineage.handedBack ? 'What happened:' : 'What changed:'}</span> {lineage.change}
              </p>
            )}
            {!lineage && a.decisionNote && <p className="mt-2 text-[13px] text-ink-soft">Your reason: {a.decisionNote}</p>}
            {a.edited && <p className="mt-2 text-[12px] text-ink-faint">You edited this before.</p>}
          </Zone>

          {/* 4. if you approve */}
          <Zone label="If you approve">
            <p className="text-[14px] leading-relaxed text-ink">{consequence}</p>
          </Zone>
        </div>

        {/* actions */}
        {open && (
          <div className="mt-2 space-y-3 border-t border-line pt-4">
            <AnimatePresence initial={false}>
              {rejecting && (
                <motion.div
                  initial={reduce ? false : { height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={{ duration: dur }}
                  className="overflow-hidden"
                >
                  <label className="block space-y-1.5 px-0.5 pb-1 text-[13px] font-medium text-ink">
                    Why not?
                    <span className="block text-[12px] font-normal text-ink-soft">
                      {canEdit ? "I'll redraft it with your reason in mind." : 'A reason is optional. I will drop this one.'}
                    </span>
                    <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={500} className={field} autoFocus placeholder="e.g. Too formal, say we can do Thursday instead" />
                  </label>
                </motion.div>
              )}
            </AnimatePresence>
            <div className="flex flex-wrap items-center gap-2">
              {!rejecting && (
                <button type="button" disabled={pending} onClick={() => decide('approved')} className={linkButtonClass(isFlagged ? 'success' : 'primary')}>
                  {pending ? 'Working…' : approveLabel}
                </button>
              )}
              {!rejecting && canEdit && (
                <button type="button" disabled={pending} aria-pressed={editing} onClick={() => setEditing(!editing)} className={linkButtonClass('secondary')}>
                  {editing ? 'Done editing' : 'Edit'}
                </button>
              )}
              {rejecting ? (
                <>
                  <button type="button" disabled={pending} onClick={() => decide('rejected')} className={linkButtonClass('primary')}>
                    {pending ? 'Working…' : canEdit ? 'Not this, redraft' : 'Not this'}
                  </button>
                  <button type="button" disabled={pending} onClick={() => setRejecting(false)} className={linkButtonClass('secondary')}>
                    Back
                  </button>
                </>
              ) : (
                <button type="button" disabled={pending} onClick={() => setRejecting(true)} className={linkButtonClass('secondary')}>
                  Not this
                </button>
              )}
            </div>
            {error && (
              <p role="alert" className="max-w-xl text-xs text-danger">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </motion.article>
  )

  return (
    <AnimatePresence mode="wait" initial={false}>
      {finalStatus ? receiptEl : fullEl}
    </AnimatePresence>
  )
}
