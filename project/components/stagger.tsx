'use client'

import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'

// Fades and lifts its children in, staggered by `index`. Respects reduced motion.
export default function Reveal({
  index = 0,
  children,
  className,
  as = 'div',
}: {
  index?: number
  children: ReactNode
  className?: string
  as?: 'div' | 'li' | 'section'
}) {
  const reduce = useReducedMotion()
  const M = motion[as]
  return (
    <M
      className={className}
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: Math.min(index, 12) * 0.05, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </M>
  )
}
