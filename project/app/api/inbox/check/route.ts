import { NextResponse } from 'next/server'
import { callApi } from '@/lib/api'
import { authError } from '@/lib/auth'

// "Check now" and the check after "Not this, redraft". A route handler, not a server action: the inbox run is
// synchronous and can take a while, and Next runs one client's server actions one at a time, so an action here
// would freeze every other button (approve, edit) until the run finished.
export async function POST() {
  const denied = await authError()
  if (denied) return NextResponse.json({ error: denied }, { status: 401 })
  const { error } = await callApi('/process-inbox', 'POST')
  if (error && /409|already running|busy/i.test(error)) return NextResponse.json({ busy: true })
  if (error) return NextResponse.json({ error }, { status: 502 })
  return NextResponse.json({ ok: true })
}
