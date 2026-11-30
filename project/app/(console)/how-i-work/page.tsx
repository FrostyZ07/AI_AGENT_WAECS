import LearnedPanel from '@/components/how-i-work/learned'
import MyVoice from '@/components/how-i-work/my-voice'
import ShoulderToggle from '@/components/how-i-work/shoulder-toggle'
import SettingsForm from '@/components/settings-form'
import { ErrorNotice, PageHeader } from '@/components/dashboard'
import Reveal from '@/components/stagger'
import { getAudit, getState } from '@/lib/api'
import { learnProfile } from '@/lib/narrate'

export const metadata = { title: 'How I work' }

export default async function HowIWorkPage({
  searchParams,
}: {
  searchParams: Promise<{ connected?: string; google_error?: string }>
}) {
  const [{ data, error }, q, decided, created] = await Promise.all([
    getState(),
    searchParams,
    getAudit({ event: 'approval_decided', limit: 500 }),
    getAudit({ event: 'approval_created', limit: 500 }),
  ])
  if (!data) return <ErrorNotice>{error}</ErrorNotice>
  const notice = q.google_error ? `Google connection failed: ${q.google_error}` : q.connected ? 'Google connected.' : undefined
  const learned = learnProfile([...(created.data?.entries ?? []), ...(decided.data?.entries ?? [])])

  return (
    <>
      <PageHeader eyebrow="How I work" title="How I work" description="These are my standing rules. Change a word and I'll follow it from my next run." />
      <div className="max-w-3xl space-y-6">
        <SettingsForm initial={data.settings} google={data.google} connectUrl="/connect/google" notice={notice} />
        <Reveal index={4}>
          <LearnedPanel learned={learned} />
        </Reveal>
        <Reveal index={5}>
          <MyVoice />
        </Reveal>
        <Reveal index={6}>
          <ShoulderToggle />
        </Reveal>
      </div>
    </>
  )
}
