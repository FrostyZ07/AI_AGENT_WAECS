'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { CalendarClock, CheckCheck, CornerDownLeft, FileText, Inbox, ListChecks, Mic, NotebookPen, Search, Sparkles, Square, type LucideIcon } from 'lucide-react'
import { completeFollowUpAction, generateBriefAction, prepMeetingAction, processInboxAction } from '@/app/actions'
import { joinParts, summarizeSince, summaryParts } from '@/lib/narrate'
import { speak, speechSupported, stopSpeaking } from '@/lib/speech'
import { useFocusTrap } from '@/lib/use-focus-trap'
import type { AuditEntry } from '@/lib/types'

export type AskMeeting = { id: string; title: string; day: number; start: string; attendeeEmails?: string[]; allDay?: boolean }
export type AskFollowUp = { id: string; task: string }
export type AskPending = { id: string; summary: string; type: string }

type Reply = { text: string; lines?: string[]; href?: string; hrefLabel?: string; error?: boolean; speaking?: boolean }

type Cmd = {
  id: string
  title: string
  hint: string
  icon: LucideIcon
  words: string // searchable text
  run: () => Promise<Reply | void> | Reply | void
  keepOpen?: boolean // answers inline instead of closing
}

const STOP = new Set(['my', 'the', 'a', 'an', 'to', 'me', 'for', 'please', 'can', 'you', 'i', 'of', 'on', 'and', 'what', 'is', 'are', 'do', 'did', 'up', 'now', 'it', 'with'])
const BUSY = /409|busy|already/i

const tokens = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t && !STOP.has(t))

const isSubsequence = (needle: string, hay: string) => {
  let i = 0
  for (const ch of hay) if (ch === needle[i]) i++
  return i === needle.length
}

// Simple keyword / fuzzy score: how well each typed word matches a word in the command's text.
function score(query: string[], words: string[]): number {
  if (query.length === 0) return 0
  let total = 0
  for (const q of query) {
    let best = 0
    for (const w of words) {
      let s = 0
      if (w === q) s = 3
      else if (w.startsWith(q)) s = 2.4
      else if (q.length >= 3 && w.includes(q)) s = 1.5
      else if (q.length >= 3 && isSubsequence(q, w)) s = 0.8
      if (s > best) best = s
    }
    total += best
  }
  return total / query.length
}

function dayWord(day: number, start: string) {
  return `${day === 0 ? 'today' : day === 1 ? 'tomorrow' : `in ${day} days`}${start ? ` at ${start}` : ''}`
}

export default function CommandBar({
  meetings,
  followUps,
  pending,
  entries,
  briefText,
}: {
  meetings: AskMeeting[]
  followUps: AskFollowUp[]
  pending: AskPending[]
  entries: AuditEntry[] // trimmed audit entries (enough for today's summary)
  briefText: string | null
}) {
  const router = useRouter()
  const reduce = useReducedMotion()
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const [running, setRunning] = useState<string | null>(null)
  const [reply, setReply] = useState<Reply | null>(null)
  const [canSpeak, setCanSpeak] = useState(false)

  useFocusTrap(root, open)

  useEffect(() => {
    setCanSpeak(speechSupported())
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    const onOpen = () => setOpen(true)
    window.addEventListener('keydown', onKey)
    window.addEventListener('ea:open-ask', onOpen)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('ea:open-ask', onOpen)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setQ('')
      setSel(0)
      setReply(null)
      window.setTimeout(() => input.current?.focus(), 30)
    }
  }, [open])

  const close = () => setOpen(false)

  const cmds = useMemo<Cmd[]>(() => {
    const act = (fn: () => Promise<string | null>, ok: string): (() => Promise<Reply>) => async () => {
      const err = await fn()
      router.refresh()
      if (!err) return { text: ok }
      return BUSY.test(err) ? { text: "I'm already on it." } : { text: `That didn't work: ${err}`, error: true }
    }

    const list: Cmd[] = [
      {
        id: 'inbox',
        title: 'Check my inbox',
        hint: 'I read anything new and draft what I can',
        icon: Inbox,
        words: 'check inbox mail email emails process read new messages now',
        keepOpen: true,
        run: act(processInboxAction, 'Done — I checked your inbox.'),
      },
      {
        id: 'brief',
        title: 'Write my briefing',
        hint: 'A fresh briefing for today',
        icon: Sparkles,
        words: 'write refresh generate briefing brief summary morning update',
        keepOpen: true,
        run: act(generateBriefAction, 'Done — I wrote a fresh briefing. It is on Home.'),
      },
      {
        id: 'waiting',
        title: "What's waiting on me?",
        hint: 'Your pending decisions',
        icon: ListChecks,
        words: 'whats waiting pending decisions need approvals signature held queue',
        keepOpen: true,
        run: () =>
          pending.length === 0
            ? { text: "Nothing is waiting on you. I'll bring you anything new." }
            : {
                text: `${pending.length} ${pending.length === 1 ? 'thing is' : 'things are'} waiting on you${pending.length > 3 ? '. The first three:' : ':'}`,
                lines: pending.slice(0, 3).map((p) => p.summary),
                href: '/decide',
                hrefLabel: 'Go through them',
              },
      },
      {
        id: 'today',
        title: 'What did you do today?',
        hint: 'From my own log',
        icon: FileText,
        words: 'what did you do today done activity summary so far',
        keepOpen: true,
        run: () => {
          const midnight = new Date().setHours(0, 0, 0, 0)
          const parts = summaryParts(summarizeSince(entries, midnight))
          return {
            text: parts.length ? `Today I ${joinParts(parts)}.` : "I haven't done anything yet today. I'm watching your inbox.",
            href: '/activity',
            hrefLabel: 'Everything I did',
          }
        },
      },
    ]

    if (canSpeak) {
      list.push({
        id: 'read',
        title: 'Read my briefing',
        hint: 'Aloud, in my voice',
        icon: Mic,
        words: 'read my briefing aloud speak listen play say',
        keepOpen: true,
        run: () => {
          if (!briefText) return { text: "I haven't written a briefing yet. Ask me to write it first." }
          speak(briefText, () => setReply((r) => (r?.speaking ? { text: 'Finished reading your briefing.' } : r)))
          return { text: 'Reading your briefing now.', speaking: true }
        },
      })
    }

    const nav: [string, string, string][] = [
      ['/home', 'Home', 'home start desk overview'],
      ['/decide', 'Decide', 'decide approvals sign queue'],
      ['/inbox', 'Inbox', 'inbox emails mail requests'],
      ['/schedule', 'Schedule', 'schedule calendar meetings agenda'],
      ['/activity', 'Activity', 'activity log history timeline'],
      ['/how-i-work', 'How I work', 'how work settings rules preferences voice'],
    ]
    for (const [href, label, words] of nav) {
      list.push({ id: `go-${href}`, title: `Go to ${label}`, hint: href, icon: CornerDownLeft, words: `go open show navigate ${words}`, run: () => router.push(href) })
    }

    for (const m of meetings) {
      if (m.allDay || !(m.attendeeEmails?.length ?? 0) || m.day < 0) continue
      list.push({
        id: `prep-${m.id}`,
        title: `Prep for ${m.title}`,
        hint: `${dayWord(m.day, m.start)} · I gather the context`,
        icon: NotebookPen,
        words: `prep prepare brief meeting ${m.title}`,
        keepOpen: true,
        run: act(() => prepMeetingAction(m.id), `Done — I prepared '${m.title}'.`),
      })
    }
    for (const f of followUps) {
      list.push({
        id: `done-${f.id}`,
        title: `Mark done: ${f.task}`,
        hint: 'Closes the follow-up',
        icon: CheckCheck,
        words: `mark done complete finish close follow up followup ${f.task}`,
        keepOpen: true,
        run: act(() => completeFollowUpAction(f.id), `Done — I marked '${f.task}' as done.`),
      })
    }
    return list
  }, [meetings, followUps, pending, entries, briefText, canSpeak, router])

  const results = useMemo(() => {
    const qt = tokens(q)
    if (qt.length === 0) return cmds.filter((c) => ['inbox', 'brief', 'waiting', 'today', 'read', 'go-/home', 'go-/decide'].includes(c.id))
    return cmds
      .map((c) => ({ c, s: score(qt, tokens(`${c.title} ${c.words}`)) }))
      .filter((x) => x.s >= 0.9)
      .sort((a, b) => b.s - a.s)
      .slice(0, 6)
      .map((x) => x.c)
  }, [q, cmds])

  useEffect(() => setSel(0), [q])

  const run = async (c: Cmd) => {
    if (running) return
    setRunning(c.id)
    setReply(null)
    try {
      const r = await c.run()
      if (r) setReply(r)
      else close()
    } catch (e) {
      setReply({ text: `That didn't work: ${e instanceof Error ? e.message : 'something went wrong'}`, error: true })
    } finally {
      setRunning(null)
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSel((s) => (results.length ? (s + 1) % results.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSel((s) => (results.length ? (s - 1 + results.length) % results.length : 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (results[sel]) run(results[sel])
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[80] flex items-start justify-center bg-ink/30 px-4 pt-[12vh] backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.15 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) close()
          }}
        >
          <motion.div
            ref={root}
            role="dialog"
            aria-modal="true"
            aria-label="Ask me"
            tabIndex={-1}
            onKeyDown={onKeyDown}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: reduce ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-line-strong bg-card shadow-[0_24px_64px_-16px_rgb(19_78_74/0.45)] outline-none"
          >
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search aria-hidden="true" className="size-4 shrink-0 text-ink-faint" />
              <input
                ref={input}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                role="combobox"
                aria-expanded="true"
                aria-controls="ask-results"
                aria-activedescendant={results[sel] ? `ask-${results[sel].id}` : undefined}
                aria-label="Ask me"
                autoComplete="off"
                spellCheck={false}
                placeholder="Ask me to… (check my inbox, prep for Q4 planning)"
                className="h-14 min-w-0 flex-1 bg-transparent font-reading text-[19px] text-ink outline-none placeholder:text-ink-faint"
              />
              <kbd className="hidden rounded border border-line-strong bg-paper px-1.5 font-mono text-[11px] text-ink-faint sm:inline">Esc</kbd>
            </div>

            <AnimatePresence initial={false}>
              {reply && (
                <motion.div
                  key="reply"
                  role="status"
                  aria-live="polite"
                  initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className={`border-b border-line px-5 py-4 ${reply.error ? 'bg-danger-soft' : 'bg-agent-soft/60'}`}>
                    <p className={`font-reading text-[19px] leading-snug wrap-anywhere ${reply.error ? 'text-danger' : 'text-ink'}`}>{reply.text}</p>
                    {reply.lines && (
                      <ol className="mt-2 list-decimal space-y-1 pl-5 font-reading text-[17px] leading-snug text-ink-soft">
                        {reply.lines.map((l, i) => (
                          <li key={i} className="wrap-anywhere">
                            {l}
                          </li>
                        ))}
                      </ol>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      {reply.href && (
                        <button
                          type="button"
                          onClick={() => {
                            router.push(reply.href!)
                            close()
                          }}
                          className="text-[13px] font-medium text-agent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
                        >
                          {reply.hrefLabel ?? 'Open'} →
                        </button>
                      )}
                      {reply.speaking && (
                        <button
                          type="button"
                          onClick={() => {
                            stopSpeaking()
                            setReply({ text: 'Okay, I stopped.' })
                          }}
                          className="inline-flex items-center gap-1 text-[13px] font-medium text-agent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
                        >
                          <Square aria-hidden="true" className="size-3 fill-current" /> Stop
                        </button>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <ul id="ask-results" role="listbox" aria-label="What I can do" className="max-h-[46vh] overflow-y-auto p-2">
              {results.length === 0 && (
                <li className="px-3 py-6 text-center font-reading text-[17px] text-ink-soft">I can&apos;t do that from here yet. Try &ldquo;check my inbox&rdquo; or &ldquo;what&apos;s waiting on me&rdquo;.</li>
              )}
              {results.map((c, i) => {
                const Icon = c.icon
                const active = i === sel
                return (
                  <li
                    key={c.id}
                    id={`ask-${c.id}`}
                    role="option"
                    aria-selected={active}
                    onMouseMove={() => setSel(i)}
                    onClick={() => run(c)}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 ${active ? 'bg-agent-soft' : ''}`}
                  >
                    <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${active ? 'bg-card text-agent' : 'bg-card-2 text-ink-soft'}`}>
                      {running === c.id ? <CalendarClock aria-hidden="true" className="size-4 animate-pulse motion-reduce:animate-none" /> : <Icon aria-hidden="true" className="size-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-nav text-[14px] font-medium text-ink">{running === c.id ? 'Working on it…' : c.title}</span>
                      <span className="block truncate text-[12px] text-ink-soft">{c.hint}</span>
                    </span>
                    {active && <CornerDownLeft aria-hidden="true" className="size-3.5 shrink-0 text-ink-faint" />}
                  </li>
                )
              })}
            </ul>

            <p className="border-t border-line bg-paper/60 px-4 py-2.5 text-[12px] text-ink-soft">
              I can do these from here. Anything that sends or pays still waits for your approval.
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
