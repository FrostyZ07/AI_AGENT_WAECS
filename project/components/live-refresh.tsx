'use client'

import { useEffect, useRef, useTransition } from 'react'
import { useRouter } from 'next/navigation'

const IDLE_MS = 45_000 // normal pace: the agent itself only checks mail every few minutes
const BUSY_MS = 8_000 // while I'm working through the inbox
const MIN_GAP_MS = 10_000 // focus/visibility events never refresh more often than this

// Keeps the console current without a manual reload. Each refresh re-renders the server components, which costs
// several agent-API calls, so it never overlaps a refresh or a page change that is still loading.
export default function LiveRefresh({ busy }: { busy: boolean }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const pendingRef = useRef(pending)
  const lastRef = useRef(0)

  useEffect(() => {
    pendingRef.current = pending
  }, [pending])

  useEffect(() => {
    // A hidden tab still refreshes if you opted in to "Tap me on the shoulder", so a new decision can reach you.
    const tapOptIn = () => {
      try {
        return localStorage.getItem('ea:notify') === '1'
      } catch {
        return false
      }
    }
    const refresh = (force: boolean) => {
      if (pendingRef.current) return
      if (document.visibilityState !== 'visible' && !tapOptIn()) return
      if (!force && Date.now() - lastRef.current < MIN_GAP_MS) return
      lastRef.current = Date.now()
      startTransition(() => router.refresh())
    }
    lastRef.current = Date.now() // the page was just rendered
    const id = window.setInterval(() => refresh(true), busy ? BUSY_MS : IDLE_MS)
    const onWake = () => refresh(false)
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', onWake)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('focus', onWake)
    }
  }, [busy, router])

  return null
}
