'use client'

import { useSyncExternalStore } from 'react'

// One shared "I'm checking your inbox" flag for the whole console: the status strip, redraft stubs and live refresh
// all read it, whichever button started the check.
let checking = false
const listeners = new Set<() => void>()
const set = (v: boolean) => {
  checking = v
  listeners.forEach((l) => l())
}

export function useChecking(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => checking,
    () => false,
  )
}

export type CheckResult = { ok?: true; busy?: true; error?: string }

/** Starts an inbox run without blocking anything else on the page. `refresh` is router.refresh. */
export async function startCheck(refresh: () => void): Promise<CheckResult> {
  if (checking) return { busy: true }
  set(true)
  // Pick up `busy` from /status soon, so the strip's desk ticker shows what I'm reading while I work.
  const early = window.setTimeout(refresh, 1_200)
  try {
    const res = await fetch('/api/inbox/check', { method: 'POST' })
    const j = (await res.json().catch(() => ({}))) as CheckResult
    if (!res.ok) return { error: j.error ?? `Check failed (${res.status})` }
    return j
  } catch {
    return { error: "I couldn't reach my desk." }
  } finally {
    window.clearTimeout(early)
    set(false)
    refresh()
  }
}
