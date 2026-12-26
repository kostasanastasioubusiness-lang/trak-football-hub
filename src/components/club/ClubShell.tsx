import type { ReactNode } from 'react'
import { ClubNavBar } from './ClubNavBar'
import { Avatar } from '@/components/arc/avatar/avatar'
import { PageTop } from '@/components/coach/PageTop'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'

export function ClubShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen" style={{ background: 'rgb(var(--t-ground))', fontFamily: 'var(--t-font)' }}>
      <div className="mx-auto max-w-[430px] px-5 pb-28 pt-6">{children}</div>
      <ClubNavBar />
    </div>
  )
}

// TRAK-981: the academy's section headings are the shared piece, as on every role.
export { SectionLabel } from '@/components/trak/standard/SectionLabel'

export function ClubCard({ children, className = '', style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <div
      className={className}
      style={{
        background: 'rgb(var(--t-surface))',
        border: '1px solid rgb(var(--t-line))',
        borderRadius: 16,
        ...style,
      }}
    >
      {children}
    </div>
  )
}

/** The academy's tab pages have the one page header (TRAK-982): its mark and the page's name, and under it the academy and
 *  what's known of it. Without `title` the page is the academy's own (Overview). `coaches`: null while it isn't known. */
export function ClubHeader({ club, coaches, title, line }: { club?: string; coaches?: number | null; title?: string; line?: ReactNode }) {
  const { t } = useTranslation()
  const { profile } = useAuth()
  const name = club || t('parked:academy')
  return (
    <PageTop className="pt-0" title={title ?? name} mark={<span className="arc flex flex-none"><Avatar name={club || profile?.full_name || name} size="md" /></span>} below={<div className="grid gap-3">
      {/* Its line is there before the academy's name is, so nothing under it moves. */}
      {title && club !== undefined && <p className="min-h-5 text-caption text-ink-2">{club}</p>}
      {line && <p className="text-caption text-ink-3">{line}</p>}
      {coaches !== undefined && <div className="flex gap-2">
        <Pill label={t('parked:pilotActive')} accent />
        <Pill label={coaches === null ? t('parked:coachesUnknown') : t('parked:coachesCount', { count: coaches })} />
      </div>}
    </div>} />
  )
}

export function Pill({ label, accent = false }: { label: string; accent?: boolean }) {
  return (
    <span
      className="inline-flex items-center px-3 py-1 rounded-full text-note"
      style={
        accent
          ? { color: 'rgb(var(--t-brand))', background: 'rgb(var(--t-brand) / 0.12)', border: '1px solid rgb(var(--t-brand) / 0.25)' }
          : { color: 'rgb(var(--t-ink-3))', background: 'rgb(var(--t-raised))', border: '1px solid rgb(var(--t-line))' }
      }
    >
      {label}
    </span>
  )
}
