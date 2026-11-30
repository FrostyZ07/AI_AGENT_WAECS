import { Archive, Check, Undo2 } from 'lucide-react'

export type SlipDay = { key: string; label: string; count: number }
export type SlipDecided = { key: string; text: string; when: string; approved: boolean }

// "Set aside for you": paper receipts for what I handled without bothering you, and what you recently decided.
export default function SetAside({ days, decided }: { days: SlipDay[]; decided: SlipDecided[] }) {
  if (days.length === 0 && decided.length === 0) {
    return <p className="font-reading text-[18px] text-ink-soft">Nothing set aside yet, and nothing decided recently.</p>
  }
  return (
    <ul className="space-y-2.5">
      {days.map((d, i) => (
        <li key={d.key} className={`receipt flex items-center gap-3 ${i % 2 ? 'rotate-[0.4deg]' : '-rotate-[0.3deg]'}`}>
          <Archive aria-hidden="true" className="size-4 shrink-0 text-ink-faint" />
          <span className="min-w-0 flex-1 text-[16px] leading-snug">
            <span className="font-semibold">{d.label}</span> · set aside {d.count} {d.count === 1 ? 'newsletter or no-reply email' : 'newsletters and no-reply emails'}
          </span>
        </li>
      ))}
      {decided.map((d, i) => (
        <li key={d.key} className={`receipt flex items-center gap-3 ${i % 2 ? '-rotate-[0.3deg]' : 'rotate-[0.4deg]'}`}>
          {d.approved ? <Check aria-hidden="true" className="size-4 shrink-0 text-ok" strokeWidth={2.4} /> : <Undo2 aria-hidden="true" className="size-4 shrink-0 text-ink-faint" />}
          <span className="min-w-0 flex-1 text-[16px] leading-snug wrap-anywhere">{d.text}</span>
          {d.when && <span className="shrink-0 font-mono text-[11px] tabular-nums text-ink-faint">{d.when}</span>}
        </li>
      ))}
    </ul>
  )
}
