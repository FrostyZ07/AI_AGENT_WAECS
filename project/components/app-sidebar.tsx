'use client'

import { useEffect, useState, useSyncExternalStore, type MouseEvent } from 'react'
import Link, { useLinkStatus } from 'next/link'
import { usePathname } from 'next/navigation'
import { Activity, CalendarDays, Home, Inbox, Loader2, LogOut, PenLine, ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { logoutAction } from '@/app/login/actions'
import Brand from '@/components/brand'

const navigation = [
  { label: 'Home', href: '/home', icon: Home },
  { label: 'Decide', href: '/decide', icon: PenLine, badge: true },
  { label: 'Inbox', href: '/inbox', icon: Inbox },
  { label: 'Schedule', href: '/schedule', icon: CalendarDays },
  { label: 'Activity', href: '/activity', icon: Activity },
  { label: 'How I work', href: '/how-i-work', icon: SlidersHorizontal },
]

const noop = () => () => {}

// Spinner on the link that is loading (Next's own pending state for that <Link>).
function PendingHint() {
  const { pending } = useLinkStatus()
  return pending ? <Loader2 aria-hidden="true" className="size-3.5 shrink-0 animate-spin text-agent" /> : null
}

// Pages wait on the agent API, so a click can take a moment. Highlight the clicked tab and show a progress bar at once.
function useOptimisticNav(pathname: string | null) {
  const [target, setTarget] = useState<string | null>(null)
  useEffect(() => setTarget(null), [pathname])
  const onNav = (href: string) => (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || href === pathname) return
    setTarget(href)
  }
  return { target, onNav }
}
const ring = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-agent'

export default function AppSidebar({ pendingApprovals }: { pendingApprovals: number }) {
  // The prerendered shell doesn't know the URL, so the first client render must match it (no active link);
  // the active link is applied right after hydration. Avoids a hydration mismatch on aria-current/className.
  const hydrated = useSyncExternalStore(noop, () => true, () => false)
  const pathname = usePathname()
  const current = hydrated ? pathname : null
  const { target, onNav } = useOptimisticNav(pathname)
  const shown = target ?? current
  const isActive = (href: string) => shown === href || (shown?.startsWith(`${href}/`) ?? false)

  return (
    <>
      {target && (
        <div role="progressbar" aria-label="Opening page" className="fixed inset-x-0 top-0 z-50 h-[3px] overflow-hidden bg-agent-soft">
          <div className="h-full w-1/3 animate-[nav-progress_1.1s_ease-in-out_infinite] rounded-full bg-agent" />
        </div>
      )}
      <aside className="fixed inset-y-0 left-0 z-20 hidden w-[248px] flex-col border-r border-line bg-card px-4 py-6 md:flex">
        <Link href="/home" className={`mb-9 flex items-center gap-3 rounded-lg px-2 ${ring}`}>
          <Brand />
        </Link>
        <nav aria-label="Main navigation" className="flex flex-col gap-1">
          {navigation.map(({ label, href, icon: Icon, badge }) => {
            const on = isActive(href)
            return (
              <Link
                key={href}
                href={href}
                onClick={onNav(href)}
                aria-current={on ? 'page' : undefined}
                className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 font-nav text-[14px] font-medium tracking-[0.01em] transition-colors ${ring} ${on ? 'bg-agent-soft text-agent' : 'text-ink-soft hover:bg-card-2 hover:text-ink'}`}
              >
                {on && <span aria-hidden="true" className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-agent" />}
                <Icon aria-hidden="true" className="size-[17px]" strokeWidth={1.8} />
                {label}
                <PendingHint />
                {badge && pendingApprovals > 0 && (
                  <span className="ml-auto rounded-full bg-you px-2 py-0.5 text-[11px] font-semibold tabular-nums text-white">
                    <span className="sr-only">{pendingApprovals} waiting: </span>
                    {pendingApprovals}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>
        <div className="mt-auto rounded-2xl border border-line bg-card-2 p-4 shadow-[0_1px_2px_rgb(19_78_74/0.05)]">
          <div className="mb-1.5 flex items-center gap-2 font-heading text-[14px] font-medium text-ink">
            <ShieldCheck aria-hidden="true" className="size-4 text-agent" strokeWidth={1.8} />
            My promise
          </div>
          <p className="text-[12.5px] leading-relaxed text-ink-soft">I never send or pay without you.</p>
          <form action={logoutAction} className="mt-3 border-t border-line pt-3">
            <button type="submit" className={`flex min-h-8 items-center gap-2 rounded-md text-[13px] font-medium text-ink-soft hover:text-ink ${ring}`}>
              <LogOut aria-hidden="true" className="size-3.5" /> Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="border-b border-line bg-card px-4 py-3 md:hidden">
        <div className="mb-3">
          <Brand size="sm" />
        </div>
        <nav aria-label="Main navigation" className="flex gap-1 overflow-x-auto pb-0.5">
          {navigation.map(({ label, href, icon: Icon, badge }) => {
            const on = isActive(href)
            return (
              <Link
                key={href}
                href={href}
                onClick={onNav(href)}
                aria-current={on ? 'page' : undefined}
                className={`flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 font-nav text-[14px] font-medium ${ring} ${on ? 'bg-agent-soft text-agent' : 'text-ink-soft hover:bg-card-2'}`}
              >
                <Icon aria-hidden="true" className="size-3.5" />
                {label}
                <PendingHint />
                {badge && pendingApprovals > 0 && (
                  <span className="rounded-full bg-you px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">{pendingApprovals}</span>
                )}
              </Link>
            )
          })}
        </nav>
      </div>
    </>
  )
}
