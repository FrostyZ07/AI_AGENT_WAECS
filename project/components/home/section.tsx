import type { ReactNode } from 'react'

// Section header used across Home: small mono eyebrow, serif title, optional count and right-hand slot.
export default function SectionHead({
  eyebrow,
  title,
  count,
  aside,
  id,
}: {
  eyebrow: string
  title: string
  count?: number
  aside?: ReactNode
  id?: string
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-3">
      <div className="min-w-0">
        <p className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-ink-faint">{eyebrow}</p>
        <h2 id={id} className="font-heading text-[24px] font-medium leading-tight tracking-tight sm:text-[28px]">
          {title}
          {count !== undefined && <span className="ml-2 align-middle font-mono text-[13px] font-normal tabular-nums text-ink-faint">{count}</span>}
        </h2>
      </div>
      {aside && <div className="shrink-0">{aside}</div>}
    </div>
  )
}
