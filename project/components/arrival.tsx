'use client'

import { useRef } from 'react'
import { motion } from 'motion/react'
import { useMotion } from '@/lib/motion'

/** Remembers which ids were on screen at first render; anything after that is "new". */
export function useArrivals(ids: string[]) {
  const seen = useRef<Set<string> | null>(null)
  if (seen.current === null) seen.current = new Set(ids)
  return (id: string) => !seen.current!.has(id)
}

/** The same soft wash the timeline uses for a new line, so a new card and its line light up together. */
export function ArrivalGlow({ show }: { show: boolean }) {
  const { reduce } = useMotion()
  if (!show || reduce) return null
  return (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none absolute -inset-1 z-0 rounded-2xl bg-agent-soft"
      initial={{ opacity: 0.9 }}
      animate={{ opacity: 0 }}
      transition={{ duration: 2.4, ease: 'easeOut' }}
    />
  )
}
