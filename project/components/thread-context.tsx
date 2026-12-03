'use client'

import { createContext, useCallback, useContext, useMemo, useState } from 'react'

// Which email's thread is under the pointer. Hovering a timeline line lights up its card, and the card lights up
// its lines, so one email reads as one piece of work across the page.
type Ctx = { active: string | null; set: (id: string | null) => void }
const ThreadCtx = createContext<Ctx>({ active: null, set: () => {} })

export function ThreadProvider({ children }: { children: React.ReactNode }) {
  const [active, setActive] = useState<string | null>(null)
  const set = useCallback((id: string | null) => setActive(id), [])
  const value = useMemo(() => ({ active, set }), [active, set])
  return <ThreadCtx.Provider value={value}>{children}</ThreadCtx.Provider>
}

/** Spread `props` on the element; `active` is true while any element of the same thread is hovered or focused. */
export function useThreadHover(requestId?: string | null) {
  const { active, set } = useContext(ThreadCtx)
  const id = requestId ?? null
  return {
    active: id !== null && active === id,
    props: id
      ? {
          onMouseEnter: () => set(id),
          onMouseLeave: () => set(null),
          onFocus: () => set(id),
          onBlur: () => set(null),
        }
      : {},
  }
}
