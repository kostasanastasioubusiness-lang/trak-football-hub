import type { HTMLAttributes, ReactNode } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { CoachMenuButton } from '@/components/coach/CoachFrame'

/* TRAK-422 (Kostas, 13 Nov): ONE page title on every coach page. Its style is the design standard's (TRAK-768,
   docs/design-system/colour-and-type.md): 28 px on a phone, 32 px from a tablet, extra-bold. The title's row is at least
   40 px high, the avatar's height, so the title sits at the same height whether or not the avatar, a tab switch or a
   button shares its row; and every page's header starts 20 px below the top (below the laptop's top bar), so the gap
   above the title is the same everywhere. Inner pages (a match, a training, a player) keep their own header. */
export const PAGE_TITLE = 'flex min-h-10 min-w-0 items-center text-title font-extrabold leading-none tracking-[-0.02em] text-ink'

/** TRAK-422: the second style, an inner page's title (a match, a training, Who's here, Plan session): the match page's
 *  (Arc's Page header .title), 28 px on a phone, 36 px from 560 px wide, extra-bold (design standard). */
export const INNER_TITLE = 'text-title font-extrabold leading-[1.1] tracking-[-0.03em] text-ink'

export function PageTitle({ className, children, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return <h1 className={cn(PAGE_TITLE, className)} {...rest}>{children}</h1>
}

/** The one page header (docs/design-system/navigation-and-basics.md, TRAK-982). On a phone a tab page has the person's
 *  mark and the page's name; an opened page has `trail`, its way back, with the title under it, and a
 *  coach's avatar, which opens the menu with the squad picker, moves to the right. On a laptop
 *  the frame's top bar holds the trail and the title's row stays under it as the page scrolls (.trak-title-row). Beside
 *  the title: `children` (a tab switch, buttons); under it, `below`. */
export function PageTop({ title, subtitle, pill, trail, mark, menu = true, below, titleId, className, children }: {
  title: ReactNode
  /** Beside the title, such as "U16 · 15 players". */
  subtitle?: ReactNode
  /** A StatusPill beside the subtitle, such as "Shared 22 Nov". */
  pill?: ReactNode
  trail?: ReactNode
  /** The person's mark on a tab page, for a role other than the coach. */
  mark?: ReactNode
  /** The coach's mark: the avatar that opens the side menu on a phone. */
  menu?: boolean
  below?: ReactNode
  /** For a page that labels a region with its title, or moves focus to it. */
  titleId?: string
  className?: string
  children?: ReactNode
}) {
  const { profile } = useAuth()
  const { t } = useTranslation()
  const avatar = menu && <CoachMenuButton name={profile?.full_name || t('nav:coach')} />
  return (
    <header className={cn('trak-page-top grid gap-3 pb-4', !trail && 'pt-5', className)}>
      {trail && <div className="trak-title-back -mb-2 flex h-14 items-center justify-between gap-3">{trail}{!mark && avatar}</div>}
      <div className="trak-title-row flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 self-start">
          {mark ?? (!trail && avatar)}
          <PageTitle id={titleId} tabIndex={titleId ? -1 : undefined} className={titleId ? 'outline-none' : undefined}>{title}</PageTitle>
          {subtitle && <span className="text-body font-medium text-ink-3 tabular-nums">{subtitle}</span>}
          {pill}
        </div>
        {children}
      </div>
      {below && <div className="trak-title-below">{below}</div>}
    </header>
  )
}
