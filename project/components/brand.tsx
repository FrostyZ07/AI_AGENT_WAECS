import { BriefcaseBusiness } from 'lucide-react'

// Logo mark + wordmark shared by the sidebar and the login page.
export default function Brand({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const sm = size === 'sm'
  return (
    <span className="flex items-center gap-2.5">
      <span
        className={`grid shrink-0 place-items-center bg-gradient-to-br from-agent to-ink text-white shadow-[0_2px_8px_-2px_rgb(15_118_110/0.5)] ring-1 ring-inset ring-white/20 ${sm ? 'size-8 rounded-lg' : 'size-9 rounded-xl'}`}
      >
        <BriefcaseBusiness aria-hidden="true" className={sm ? 'size-4' : 'size-[18px]'} strokeWidth={1.8} />
      </span>
      <span className="font-brand text-[22px] italic leading-none tracking-tight text-ink">Executive Assistant</span>
    </span>
  )
}
