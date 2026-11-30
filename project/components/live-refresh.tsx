'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

// Keeps the console current without a manual reload: refresh every 15s while the tab is visible (4s while I'm busy),
// and straight away when the tab regains focus. router.refresh() re-renders the server components in place.
export default function LiveRefresh({ busy }: { busy: boolean }) {
  const router = useRouter()

  useEffect(() => {
    // A hidden tab still refreshes if you opted in to "Tap me on the shoulder", so a new decision can reach you.
    const tapOptIn = () => {
      try {
        return localStorage.getItem('ea:notify') === '1'
      } catch {
        return false
      }
    }
    const tick = () => {
      if (document.visibilityState === 'visible' || tapOptIn()) router.refresh()
    }
    const id = window.setInterval(tick, busy ? 4_000 : 15_000)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('focus', tick)
    }
  }, [busy, router])

  return null
}
