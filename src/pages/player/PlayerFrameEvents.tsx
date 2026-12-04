import { cloneElement, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { addMonths, endOfMonth, format, parseISO, startOfMonth } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/contexts/AuthContext'
import { MobileShell, LoadError } from '@/components/trak'
import { Skeleton } from '@/components/arc/skeleton/skeleton'
import { LoadedWeekStrip } from '@/components/trak/WeekStrip'
import { UpdatedBadge } from '@/components/trak/UpdatedBadge'
import { Section } from '@/components/player/Section'
import { DetailLink, DetailOverList } from '@/components/player/DetailOverList'
import { MonthGrid } from '@/components/player/MonthGrid'
import { useSideMenuScreen } from '@/lib/side-menu-screen'
import { changedEventZones, SeenOnOpen, useMyTasks } from '@/lib/tasks'
import { usePlansReady } from '@/lib/player-plans'
import { comingUp, eventDay, eventHeading, eventTime, toPlayerEvent, type PlayerEvent } from '@/lib/player-events'
import { useUpcomingEvents } from '@/lib/player-upcoming'
import { localTodayISO } from '@/lib/event-time'
import { venueName } from '@/lib/venue-link'
import { dateLocale, useTranslation } from '@/lib/i18n'

/* TRAK-699 (Player frame 5/14, index TRAK-690; Imad, 2 Dec): Events in the player frame, from schedule.js's
   schedulePage() in player_app_proposal_gold.html. One column, three parts, each reading on its own (R7):
   - This week: the week picker Home has (TRAK-698): Monday to Sunday, a dot per event (a cancelled one hollow), the
     chosen day's events under it and the legend Training / Match / Cancelled;
   - Coming up: the next 5 events from today, cancelled ones left out; one the coach changed says Updated;
   - the month: a Monday-first grid with each event in its day, today marked, a cancelled event struck through, and
     arrows to the months either side, as today's calendar.
   Every event opens over the list at /player/events/<id> (TRAK-696). What the pop-up shows is slice 6 (TRAK-704):
   here only its title and when, and opening it counts as seeing it (the Updated goes). Structure only (R1). With the
   switch off this route opens Home, and Trainings, Matches and the calendar stay as today. */

const LIST = '/player/events'
const eventPath = (event: { id: string }) => `${LIST}/${encodeURIComponent(event.id)}`
const rows = 'm-0 list-none divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface p-0'
const day = (date: Date) => format(date, 'yyyy-MM-dd')
const arrow = 'grid size-11 place-items-center rounded-full text-ink-2 hover:bg-raised focus-visible:ring-2 focus-visible:ring-primary'

const toEvents = (data: unknown[] | null) =>
  (data ?? []).map(row => toPlayerEvent(row as Record<string, unknown>)).filter((e): e is PlayerEvent => e !== null)

function ComingUp({ childId }: { childId: string }) {
  const { t } = useTranslation()
  const locale = dateLocale()
  // TRAK-580, TRAK-671: changed since the player last opened it, said "Updated 12 Nov" on the academy's clock.
  const changed = changedEventZones(useMyTasks().data)
  const read = useUpcomingEvents(childId)
  return <Section label={t('common:comingUp')} read={read} what={t('common:yourEvents')} empty={t('common:nothingPlannedYet')}
    isEmpty={events => !comingUp(events).length} lines={5}>
    {events => <ul className={rows}>
      {comingUp(events).map(event => {
        const date = parseISO(event.date)
        const where = venueName(event.venue)
        return <li key={event.id}>
          <DetailLink to={eventPath(event)} className="flex min-h-[60px] w-full items-center gap-4 px-5 py-3 text-left hover:bg-raised focus-visible:bg-raised">
            <span className="grid w-9 flex-none justify-items-center leading-tight" aria-hidden="true">
              <span className="text-xs font-medium text-ink-3">{format(date, 'EEE', { locale })}</span>
              <span className="text-lg font-medium tabular-nums text-ink">{format(date, 'd')}</span>
            </span>
            <span className="grid min-w-0 flex-1">
              <span className="sr-only">{eventDay(event)}, </span>
              <span className="truncate text-[15px] font-medium text-ink">{eventHeading(event)}</span>
              <span className="truncate text-sm text-ink-3">{[eventTime(event), where].filter(Boolean).join(', ')}</span>
            </span>
            {changed.has(event.id) && <UpdatedBadge at={event.updatedAt} timeZone={changed.get(event.id)} />}
            <ChevronRight size={16} aria-hidden="true" className="flex-none text-ink-3" />
          </DetailLink>
        </li>
      })}
    </ul>}
  </Section>
}

function Month({ childId }: { childId: string }) {
  const { t } = useTranslation()
  const locale = dateLocale()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const read = useQuery({
    queryKey: ['player-events', 'month', childId, day(month)],
    enabled: !!childId,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('child_events', { p_child: childId })
        .gte('event_date', day(month)).lte('event_date', day(endOfMonth(month))).order('event_date', { ascending: true })
      if (error) throw error
      return toEvents(data)
    },
  })
  const name = format(month, 'MMMM yyyy', { locale })
  const arrows = <span className="flex items-center gap-1">
    <button type="button" className={arrow} aria-label={t('common:previousMonth')} onClick={() => setMonth(m => addMonths(m, -1))}>
      <ChevronLeft size={18} aria-hidden="true" />
    </button>
    <button type="button" className={arrow} aria-label={t('common:nextMonth')} onClick={() => setMonth(m => addMonths(m, 1))}>
      <ChevronRight size={18} aria-hidden="true" />
    </button>
  </span>
  // An empty month is still its grid: the days themselves say nothing is planned.
  return <Section label={name} extra={arrows} read={read} what={t('common:yourEvents')} empty="" isEmpty={() => false} lines={6}>
    {events => <MonthGrid month={month} events={events} today={localTodayISO()} to={eventPath} />}
  </Section>
}

/** Slice 6 (TRAK-704) fills this pop-up; until then its title, when, and the seen mark. */
function EventPopUp({ id, childId }: { id: string | undefined; childId: string }) {
  const { t } = useTranslation()
  const read = useQuery({
    queryKey: ['player-events', 'one', childId, id],
    enabled: !!childId && !!id,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('child_events', { p_child: childId }).eq('id', id!)
      if (error) throw error
      return toEvents(data)[0] ?? null
    },
  })
  const event = read.data
  return <DetailOverList list={LIST} title={event ? eventHeading(event) : t('nav:events')}
    description={event ? `${eventDay(event)}, ${eventTime(event)}` : undefined}>
    {event && <SeenOnOpen eventId={event.id} />}
    {read.isError ? <LoadError what={t('common:thisEvent')} onRetry={() => { void read.refetch() }} retrying={read.isFetching} />
      : event === undefined ? <Skeleton loading lines={2} label={t('common:loading')}>{null}</Skeleton>
        : event === null ? <p className="m-0 pb-6 text-[15px] text-ink-2">{t('common:eventGone')}</p> : null}
  </DetailOverList>
}

export default function PlayerFrameEvents() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const wide = useSideMenuScreen()
  const { id } = useParams()
  // TRAK-580, TRAK-601: the week's "Updated" and "Plan ready", as on Home.
  const changed = changedEventZones(useMyTasks().data)
  const planned = usePlansReady().data?.events
  if (!user) return null
  return <MobileShell width={wide ? 'wide' : 'page'}>
    <div className="arc grid grid-cols-[minmax(0,1fr)] gap-6 pb-4 laptop:gap-8">
      {/* The week picker titles itself "This week" and reads on its own, with its own Retry. Its Details opens the pop-up
          as a DetailLink would (overList), so closing it steps Back. */}
      <LoadedWeekStrip key={user.id} loadKey={user.id} absentFor={user.id} picker changed={changed} planned={planned}
        renderSheet={(event, trigger) => cloneElement(trigger, { onClick: () => navigate(eventPath(event), { state: { overList: true } }) })}
        load={(from, to) => supabase.rpc('child_events', { p_child: user.id })
          .gte('event_date', from).lte('event_date', to).order('event_date', { ascending: true })} />
      <ComingUp childId={user.id} />
      <Month childId={user.id} />
    </div>
    <EventPopUp id={id} childId={user.id} />
  </MobileShell>
}
