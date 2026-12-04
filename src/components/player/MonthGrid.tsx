import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { monthWeeks } from '@/lib/month-weeks'
import { DetailLink } from '@/components/player/DetailOverList'
import { CANCELLED_COLOR, EVENT_COLOR } from '@/lib/coach-events'
import { eventHeading, type PlayerEvent } from '@/lib/player-events'
import { dateLocale, useTranslation } from '@/lib/i18n'

/* TRAK-699 (Player frame 5/14): the Events section's month, from schedule.js's monthGrid() in
   player_app_proposal_gold.html. A Monday-first grid with each event written in its day (a dot in its colour, then the
   opponent or the title), today marked, a cancelled event struck through. Each event opens its pop-up at its own link.
   Today's look: the coach calendar's colours (TRAK-159). */

/** A cell's short words: the opponent for a match, else the heading. The link's name says it in full. */
const short = (event: PlayerEvent) => (event.kind === 'match' && event.opponent) || eventHeading(event)

export function MonthGrid({ month, events, today, to }: {
  month: Date
  events: PlayerEvent[]
  /** YYYY-MM-DD on this phone's clock. */
  today: string
  /** Where an event opens. */
  to: (event: PlayerEvent) => string
}) {
  const { t } = useTranslation()
  const locale = dateLocale()
  const monday = startOfWeek(new Date(2026, 0, 5), { weekStartsOn: 1 })
  const names = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  const onDay = (date: string) => events.filter(event => event.date === date)
    .sort((a, b) => (a.time ?? '99').localeCompare(b.time ?? '99'))

  return <div role="table" aria-label={format(month, 'MMMM yyyy', { locale })}
    className="overflow-hidden rounded-2xl border border-line bg-surface">
    <div role="row" className="grid grid-cols-7 border-b border-line">
      {names.map(day => <span key={day.getDay()} role="columnheader" className="py-2 text-center text-xs font-medium text-ink-3">
        <span aria-hidden="true">{format(day, 'EEE', { locale })}</span><span className="sr-only">{format(day, 'EEEE', { locale })}</span>
      </span>)}
    </div>
    {monthWeeks(month).map(week => <div key={week.find(Boolean)} role="row" className="grid grid-cols-7 border-b border-line last:border-b-0">
      {week.map((date, i) => {
        if (!date) return <span key={`blank-${i}`} role="cell" className="min-h-16 border-r border-line bg-ground/40 last:border-r-0 laptop:min-h-24" />
        const isToday = date === today
        return <span key={date} role="cell" data-today={isToday || undefined}
          className="flex min-h-16 min-w-0 flex-col gap-0.5 border-r border-line p-1 last:border-r-0 laptop:min-h-24 laptop:p-1.5">
          <span className={`grid size-6 place-items-center rounded-full text-xs tabular-nums ${isToday ? 'bg-brand font-medium text-on-brand' : 'text-ink-2'}`}>
            {parseISO(date).getDate()}{isToday && <span className="sr-only">, {t('common:todayWord')}</span>}
          </span>
          {onDay(date).map(event => {
            const cancelled = event.status === 'cancelled'
            const name = [eventHeading(event), format(parseISO(event.date), 'EEEE d MMMM', { locale }), event.time, cancelled && t('coachHome:noteCancelled')]
              .filter(Boolean).join(', ')
            return <DetailLink key={event.id} to={to(event)} aria-label={name} data-cancelled={cancelled || undefined}
              className={`flex min-h-6 min-w-0 items-center gap-1 rounded px-0.5 text-[11px] leading-tight hover:bg-raised focus-visible:ring-2 focus-visible:ring-primary laptop:text-xs ${cancelled ? 'text-ink-3 line-through' : 'text-ink'}`}>
              <span aria-hidden="true" className="size-1.5 flex-none rounded-full"
                style={cancelled ? { border: `1.5px solid ${CANCELLED_COLOR}` } : { background: EVENT_COLOR[event.kind] }} />
              <span className="truncate">{short(event)}</span>
            </DetailLink>
          })}
        </span>
      })}
    </div>)}
  </div>
}
