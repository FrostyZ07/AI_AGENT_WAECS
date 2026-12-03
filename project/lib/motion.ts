'use client'

import { useReducedMotion, type Transition } from 'motion/react'

// One motion vocabulary for everything that shows my work moving: a gentle slide plus fade, always the same pace.
export const DUR = 0.35
export const EASE: [number, number, number, number] = [0.22, 0.61, 0.36, 1]
export const FLIGHT = 0.45 // a receipt travelling into the timeline

export function useMotion() {
  const reduce = Boolean(useReducedMotion())
  const t: Transition = { duration: reduce ? 0 : DUR, ease: EASE }
  return {
    reduce,
    t,
    // Fades are kept with reduced motion; movement is not.
    enter: reduce ? { opacity: 0 } : { opacity: 0, y: 8 },
    shown: { opacity: 1, y: 0 },
    leave: reduce ? { opacity: 0 } : { opacity: 0, y: -6 },
  }
}
