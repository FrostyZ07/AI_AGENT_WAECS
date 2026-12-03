'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { BellRing, X } from 'lucide-react'

export const NOTIFY_KEY = 'ea:notify'
const TITLE = 'Needs you · Executive Assistant'
const HELD = ['payment', 'travel', 'sensitive', 'review']

type Item = { id: string; summary: string; type: string }

const clip = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)

function drawFavicon(count: number): string | null {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  if (!g) return null
  g.fillStyle = '#d97706'
  g.beginPath()
  g.arc(32, 32, 30, 0, Math.PI * 2)
  g.fill()
  g.fillStyle = '#ffffff'
  g.font = `700 ${count > 9 ? 30 : 38}px system-ui, sans-serif`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(count > 9 ? '9+' : String(count), 32, 35)
  return c.toDataURL('image/png')
}

// Makes the waiting count visible when this tab is in the background: tab title, favicon dot, a toast, and
// (only if you opted in under How I work) a browser notification when something new needs you.
export default function ShoulderTap({ pending }: { pending: Item[] }) {
  const router = useRouter()
  const reduce = useReducedMotion()
  const count = pending.length
  const prev = useRef<Set<string> | null>(null)
  const [toasts, setToasts] = useState<Item[]>([])

  // Tab title. Next rewrites the title on navigation, so watch it and keep the count in front.
  useEffect(() => {
    if (count === 0) return
    const want = `(${count}) ${TITLE}`
    let original = document.title
    if (original === want) original = 'Executive Assistant'
    document.title = want
    const obs = new MutationObserver(() => {
      if (document.title !== want) {
        original = document.title
        document.title = want
      }
    })
    obs.observe(document.head, { childList: true, subtree: true, characterData: true })
    return () => {
      obs.disconnect()
      document.title = original
    }
  }, [count])

  // Favicon: an amber dot with the count. Removing our link restores whatever icon the page had.
  useEffect(() => {
    if (count === 0) return
    const href = drawFavicon(count)
    if (!href) return
    const link = document.createElement('link')
    link.rel = 'icon'
    link.type = 'image/png'
    link.href = href
    link.dataset.eaFavicon = '1'
    document.head.appendChild(link)
    return () => link.remove()
  }, [count])

  // New approvals since the previous render: toast always, notification if opted in and I'm not in front of you.
  useEffect(() => {
    const now = new Set(pending.map((p) => p.id))
    const before = prev.current
    prev.current = now
    if (!before) return
    const fresh = pending.filter((p) => !before.has(p.id))
    if (fresh.length === 0) return
    setToasts((t) => [...t, ...fresh].slice(-3))
    try {
      const optedIn = localStorage.getItem(NOTIFY_KEY) === '1'
      if (optedIn && 'Notification' in window && Notification.permission === 'granted' && (document.visibilityState !== 'visible' || !document.hasFocus())) {
        for (const p of fresh.slice(0, 3)) {
          const n = new Notification(`I need you: ${clip(p.summary, 90)}`, { tag: `ea-${p.id}` })
          n.onclick = () => {
            window.focus()
            router.push(`/decide#a-${p.id}`)
            n.close()
          }
        }
      }
    } catch {}
  }, [pending, router])

  // Toasts clear themselves.
  useEffect(() => {
    if (toasts.length === 0) return
    const id = window.setTimeout(() => setToasts((t) => t.slice(1)), 9_000)
    return () => window.clearTimeout(id)
  }, [toasts])

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-40 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2 sm:right-6 sm:bottom-6">
      <AnimatePresence initial={false}>
        {toasts.map((p) => (
          <motion.div
            key={p.id}
            role="status"
            aria-live="polite"
            layout={!reduce}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, x: 40 }}
            transition={{ duration: reduce ? 0 : 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-auto flex items-start gap-3 rounded-xl border border-line border-l-[3px] border-l-you bg-card p-3.5 shadow-[0_12px_32px_-12px_rgb(19_78_74/0.35)]"
          >
            <BellRing aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-you" />
            <div className="min-w-0 flex-1">
              <p className="font-reading text-[16px] leading-snug text-ink wrap-anywhere">
                New: I {HELD.includes(p.type) ? 'held' : 'prepared'} &lsquo;{clip(p.summary)}&rsquo; for you
              </p>
              <Link
                href={`/decide#a-${p.id}`}
                onClick={() => setToasts((t) => t.filter((x) => x.id !== p.id))}
                className="mt-1 inline-block text-[13px] font-medium text-agent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
              >
                Review
              </Link>
            </div>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => setToasts((t) => t.filter((x) => x.id !== p.id))}
              className="grid size-6 shrink-0 place-items-center rounded-full text-ink-faint hover:bg-card-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent"
            >
              <X aria-hidden="true" className="size-3.5" />
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}
