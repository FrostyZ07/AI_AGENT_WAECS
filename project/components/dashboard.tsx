import type { ReactNode } from 'react'
import { Check, type LucideIcon } from 'lucide-react'

export const panel =
  'rounded-2xl border border-line bg-card p-5 shadow-[0_1px_2px_rgb(19_78_74/0.05),0_8px_24px_-12px_rgb(19_78_74/0.10)] sm:p-6'

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <header className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="mb-2 font-mono text-[12px] font-medium uppercase tracking-[0.14em] text-agent">{eyebrow}</p>
        <h1 className="font-heading text-[30px] font-medium leading-tight tracking-tight sm:text-[38px]">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-ink-soft">{description}</p>}
      </div>
      {action}
    </header>
  )
}

export function Panel({
  children,
  className = '',
  ...rest
}: { children: ReactNode; className?: string } & React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={`${panel} ${className}`} {...rest}>
      {children}
    </section>
  )
}

export function StatCard({ icon: Icon, label, value, detail }: { icon: LucideIcon; label: string; value: number | string; detail: string }) {
  return (
    <article className="rounded-2xl border border-line bg-card p-4 shadow-[0_1px_2px_rgb(19_78_74/0.05)]">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-[13px] font-medium text-ink-soft">{label}</h2>
        <Icon aria-hidden="true" className="size-4 text-ink-soft" strokeWidth={1.8} />
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-heading text-[32px] font-medium leading-none tracking-tight tabular-nums">{value}</span>
        <span className="text-[12px] text-ink-soft">{detail}</span>
      </div>
    </article>
  )
}

export function SectionHeading({ icon: Icon, title, count, id }: { icon: LucideIcon; title: string; count?: number; id?: string }) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2.5">
        <Icon aria-hidden="true" className="size-4 text-ink-soft" strokeWidth={1.8} />
        <h2 id={id} className="font-heading text-[18px] font-medium tracking-tight">{title}</h2>
      </div>
      {count !== undefined && (
        <span className="rounded-md bg-card-2 px-2 py-1 text-[11px] font-medium tabular-nums text-ink-soft">{count}</span>
      )}
    </div>
  )
}

export function EmptyState({ message }: { message: string }) {
  return (
    <div className="rounded-lg border border-dashed border-line-strong px-4 py-6 text-center text-xs text-ink-soft">
      {message}
    </div>
  )
}

const tones = {
  neutral: 'bg-card-2 text-ink-soft',
  info: 'bg-agent-soft text-agent',
  danger: 'bg-danger-soft text-danger',
  warning: 'bg-warn-soft text-warn',
  success: 'bg-you-soft text-you',
  accent: 'bg-agent-soft text-agent',
} as const
export type Tone = keyof typeof tones

export function Pill({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] font-medium capitalize ${tones[tone]}`}>{tone === 'success' && <Check aria-hidden="true" className="size-3" strokeWidth={2.5} />}{children}</span>
}

export const iconTile = {
  danger: 'bg-danger-soft text-danger',
  info: 'bg-agent-soft text-agent',
}

export function NoteBox({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="max-h-64 min-w-0 overflow-y-auto rounded-lg border border-line bg-card-2 px-3 py-2.5 wrap-anywhere text-[12px] leading-relaxed text-ink-soft">
      <span className="mb-1 block font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-ink-soft">{label}</span>
      <span className="whitespace-pre-wrap">{children}</span>
    </div>
  )
}

export function ErrorNotice({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-2xl border border-danger/25 bg-danger-soft p-4 text-[14px] text-danger">
      {children}
    </div>
  )
}

export function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-12 w-56 animate-pulse motion-reduce:animate-none rounded-lg bg-line" />
      <div className="h-32 animate-pulse motion-reduce:animate-none rounded-xl bg-line/70" />
      <div className="h-48 animate-pulse motion-reduce:animate-none rounded-xl bg-line/70" />
    </div>
  )
}
