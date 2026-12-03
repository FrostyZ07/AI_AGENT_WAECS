// One email = one thread of work. Groups approvals by the request they came from, so the UI can show
// "v2 · rewritten after you said …" and the in-flight redrafts between a reject and the new draft.
// Pure TypeScript, no React: used by server pages and the layout. Everything is derived from real rows.
import type { Approval, AuditEntry, Request } from '@/lib/types'

export type RedraftState = 'queued' | 'quota' | 'error' | 'stalled'

// handedBack: after your note I could not write a new version and gave the email to you instead (a review/held item).
export type Lineage = { version: number; note: string; change: string; handedBack: boolean }

export type Redraft = {
  threadKey: string
  order: number // first approval id in the thread: v1, the stub and v2 all sit in the same place
  approvalId: string // the rejected one
  requestId: string
  type: 'reply' | 'meeting'
  who: string
  subject: string | null
  note: string
  state: RedraftState
  rejectedAt: string | null // audit time, "YYYY-MM-DD HH:MM:SS"
}

export type Threads = {
  lineage: Record<string, Lineage> // approvalId -> lineage, only for approvals that are a redraft (v2+)
  redrafting: Redraft[]
  order: Record<string, number> // approvalId -> thread order
  threadKey: Record<string, string> // approvalId -> thread key
  rewrittenAs: Record<string, number> // rejected approvalId -> version of the draft that replaced it
  handedBack: Record<string, boolean> // rejected approvalId -> true if what replaced it was not a new draft
}

const STALLED_WINDOW_MS = 24 * 3_600_000
const isQuota = (text: string) => /429|RESOURCE_EXHAUSTED/i.test(text)
const isRedraftable = (a: Approval) => a.type === 'reply' || a.type === 'meeting'
const hasNote = (a: Approval) => a.status === 'rejected' && Boolean(a.decisionNote?.trim())

/** "Priya Sharma <p@x.com>" -> "Priya" (kept local so this file has no dependency on narrate). */
function first(from?: string | null): string {
  if (!from) return 'someone'
  const named = from.replace(/<[^>]*>/g, '').replace(/["']/g, '').trim()
  if (named && !named.includes('@')) return named.split(/\s+/)[0]
  return (from.match(/<([^>]+)>/)?.[1] ?? from).trim().split('@')[0] || 'someone'
}

const words = (s?: string | null) => (s ?? '').trim().split(/\s+/).filter(Boolean).length

function dayLabel(date?: string | null): string | null {
  const m = date?.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (!m) return null
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('en-GB', { weekday: 'short' })
}
const hhmm = (t?: string | null) => t?.match(/(\d{1,2}:\d{2})/)?.[1]?.padStart(5, '0') ?? null

/** What changed between my rejected draft and the new one, measured — never written by the AI. */
export function describeChange(prev: Approval, next: Approval): string {
  const fallback = 'Rewritten after your note'
  if (prev.type !== next.type) {
    if (!isRedraftable(next)) return "I couldn't write a new version, so I'm handing it to you"
    if (next.type === 'meeting') return 'Now a meeting proposal instead of a reply'
    if (next.type === 'reply') return 'Now a reply instead of a meeting'
    return fallback
  }
  const parts: string[] = []
  if (next.type === 'reply') {
    const a = words(prev.draft)
    const b = words(next.draft)
    if (a > 0 && b > 0 && Math.abs(b - a) / a >= 0.15) parts.push(`${b < a ? 'Shorter' : 'Longer'} (${a} → ${b} words)`)
  } else {
    const fromDay = prev.meetingDate ?? null
    const toDay = next.meetingDate ?? null
    const fromT = hhmm(prev.start)
    const toT = hhmm(next.start)
    if ((fromDay && toDay && fromDay !== toDay) || (fromT && toT && fromT !== toT)) {
      const label = (d: string | null, t: string | null) => [dayLabel(d), t].filter(Boolean).join(' ')
      parts.push(`Moved from ${label(fromDay, fromT)} to ${label(toDay, toT)}`)
    }
    const before = new Set((prev.attendees ?? []).map((x) => x.toLowerCase()))
    const after = new Set((next.attendees ?? []).map((x) => x.toLowerCase()))
    const added = [...after].filter((x) => !before.has(x)).length
    const removed = [...before].filter((x) => !after.has(x)).length
    if (added) parts.push(`+${added} ${added === 1 ? 'guest' : 'guests'}`)
    if (removed) parts.push(`−${removed} ${removed === 1 ? 'guest' : 'guests'}`)
  }
  return parts.length ? parts.join(' · ') : fallback
}

/**
 * approvals: every approval (as /state returns them, oldest first). requests: /state requests.
 * audit: newest-first entries; reads approval_decided (when I was told "not this") and agent_error (did the rewrite fail).
 * nowMs: for the 24h window on "I looked again but wrote nothing new".
 */
export function buildThreads(approvals: Approval[], requests: Request[], audit: AuditEntry[], nowMs = Date.now()): Threads {
  const out: Threads = { lineage: {}, redrafting: [], order: {}, threadKey: {}, rewrittenAs: {}, handedBack: {} }

  const rejectedAt = new Map<string, string>()
  for (const e of audit) {
    if (e.event !== 'approval_decided') continue
    const id = typeof e.details?.approvalId === 'string' ? e.details.approvalId : null
    if (id && e.details?.status === 'rejected' && !rejectedAt.has(id)) rejectedAt.set(id, e.at)
  }
  const errorsByRequest = new Map<string, AuditEntry[]>() // newest first
  for (const e of audit) {
    if (e.event !== 'agent_error') continue
    const rid = typeof e.details?.requestId === 'string' ? e.details.requestId : null
    if (!rid) continue
    const list = errorsByRequest.get(rid) ?? []
    list.push(e)
    errorsByRequest.set(rid, list)
  }
  const reqById = new Map(requests.map((r) => [r.id, r]))

  const byRequest = new Map<string, Approval[]>()
  for (const a of approvals) {
    const key = a.requestId ? `req:${a.requestId}` : `apr:${a.id}`
    const list = byRequest.get(key) ?? []
    list.push(a)
    byRequest.set(key, list)
  }

  for (const [key, list] of byRequest) {
    list.sort((x, y) => Number(x.id) - Number(y.id))
    const order = Number(list[0].id)
    let version = 1
    let prev: Approval | null = null // the latest rejected-with-note draft before this one
    for (const a of list) {
      out.order[a.id] = order
      out.threadKey[a.id] = key
      if (prev) {
        version += 1
        const handedBack = !isRedraftable(a)
        out.lineage[a.id] = { version, note: prev.decisionNote!.trim(), change: describeChange(prev, a), handedBack }
        out.rewrittenAs[prev.id] = version
        if (handedBack) out.handedBack[prev.id] = true
        prev = null
      }
      if (hasNote(a) && isRedraftable(a)) prev = a
    }

    // The newest draft was turned down with a note and nothing has replaced it yet: a redraft is in flight.
    const last = list[list.length - 1]
    if (!prev || prev !== last || !last.requestId) continue
    const req = reqById.get(last.requestId)
    const at = rejectedAt.get(last.id) ?? null
    const errors = (errorsByRequest.get(last.requestId) ?? []).filter((e) => !at || e.at >= at)
    let state: RedraftState
    if (req && req.processed === false) {
      state = errors.length === 0 ? 'queued' : isQuota(String(errors[0].details?.error ?? '')) ? 'quota' : 'error'
    } else {
      // Processed with no new draft (or the request is gone). Only worth showing for a day.
      const atMs = at ? Date.parse(at.replace(' ', 'T')) : NaN
      if (!Number.isFinite(atMs) || nowMs - atMs > STALLED_WINDOW_MS) continue
      state = 'stalled'
    }
    out.redrafting.push({
      threadKey: key,
      order,
      approvalId: last.id,
      requestId: last.requestId,
      type: last.type as 'reply' | 'meeting',
      who: first(last.from),
      subject: last.subject ?? last.title ?? null,
      note: last.decisionNote!.trim(),
      state,
      rejectedAt: at,
    })
  }
  out.redrafting.sort((a, b) => a.order - b.order)
  return out
}

export type ThreadItem = { key: string; order: number } & ({ kind: 'card'; a: Approval } | { kind: 'stub'; r: Redraft })

/**
 * Pending cards and in-flight redrafts in one list. Anything you sent back with a note (the rewrite in progress,
 * or what came of it) goes to the top, so it is never buried under older mail; the rest keep their order.
 */
export function threadItems(pending: Approval[], threads: Pick<Threads, 'redrafting' | 'order' | 'threadKey' | 'lineage'>): ThreadItem[] {
  // One email can have two open cards (say a reply and a meeting). Only the newest takes the email's key, since
  // that is the one that replaces a redraft stub; the others keep their own, so every key stays unique.
  const newest = new Map<string, number>()
  for (const a of pending) {
    const k = threads.threadKey[a.id] ?? `apr:${a.id}`
    newest.set(k, Math.max(newest.get(k) ?? 0, Number(a.id)))
  }
  const stubKeys = new Set(threads.redrafting.map((r) => r.threadKey))
  const items: ThreadItem[] = [
    ...pending.map((a) => {
      const k = threads.threadKey[a.id] ?? `apr:${a.id}`
      const key = newest.get(k) === Number(a.id) && !stubKeys.has(k) ? k : `${k}:apr:${a.id}`
      return { kind: 'card' as const, a, key, order: threads.order[a.id] ?? Number(a.id) }
    }),
    ...threads.redrafting.map((r) => ({ kind: 'stub' as const, r, key: r.threadKey, order: r.order })),
  ]
  const followsNote = (i: ThreadItem) => (i.kind === 'stub' || threads.lineage[i.a.id] ? 0 : 1)
  return items.sort(
    (x, y) => followsNote(x) - followsNote(y) || x.order - y.order || Number(x.kind === 'card' ? x.a.id : 0) - Number(y.kind === 'card' ? y.a.id : 0),
  )
}

/** "Priya's reply", "the meeting with Priya" — for plans and the status strip. */
export function redraftPhrase(r: Pick<Redraft, 'who' | 'type'>): string {
  return r.type === 'meeting' ? `the meeting with ${r.who}` : `${r.who}'s reply`
}
