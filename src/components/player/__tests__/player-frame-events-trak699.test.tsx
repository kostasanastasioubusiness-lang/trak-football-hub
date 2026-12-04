/**
 * TRAK-699 (Player frame 5/14, index TRAK-690): with the player_frame switch on, Events is one column with three parts:
 * This week (the week picker), Coming up (the next 5 from today, cancelled ones left out, a changed one Updated) and the
 * month (Monday first, each event in its day, today marked, a cancelled one struck through, arrows to other months).
 * Every event opens /player/events/<id>. With the switch off, the route opens today's Home. Test people are footballers.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { addDays, addMonths, format, parseISO, startOfMonth } from 'date-fns'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { SUPABASE_URL, table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { comingUp } from '@/lib/player-events'
import { monthWeeks } from '@/lib/month-weeks'
import { localTodayISO } from '@/lib/event-time'

const inDays = (n: number) => format(addDays(new Date(), n), 'yyyy-MM-dd')
const lastMonth = startOfMonth(addMonths(new Date(), -1))
const onLastMonth = (date: number) => format(new Date(lastMonth.getFullYear(), lastMonth.getMonth(), date), 'yyyy-MM-dd')
const training = (id: string, event_date: string, title: string, extra: Record<string, unknown> = {}) =>
  ({ id, event_type: 'training', title, event_date, start_time: '17:00:00', status: 'scheduled', sequence: 1, venue: 'Main pitch', ...extra })

const EVENTS = [
  training('e1', inDays(1), 'Passing'),
  { id: 'e2', event_type: 'match', title: null, event_date: inDays(2), start_time: '15:00:00', status: 'scheduled', sequence: 1, opponent: 'Rehearsal FC', home_away: 'away' },
  training('e-off', inDays(2), 'Rondos', { status: 'cancelled', start_time: '18:00:00' }),
  training('e3', inDays(3), 'Pressing', { sequence: 2 }),
  training('e4', inDays(4), 'Crossing'),
  training('e5', inDays(5), 'Shooting'),
  training('e6', inDays(6), 'Set pieces'),
  // Last month: never in Coming up.
  training('m1', onLastMonth(15), 'Finishing'),
  { id: 'm2', event_type: 'match', title: null, event_date: onLastMonth(16), start_time: '11:00:00', status: 'cancelled', sequence: 1, opponent: 'Old Rivals', home_away: 'home' },
]

/** child_events, read as PostgREST would: from today on (`or`), a date range, or one id. */
const childEvents = http.post(`${SUPABASE_URL}/rest/v1/rpc/child_events`, ({ request }) => {
  const params = new URL(request.url).searchParams
  const dates = params.getAll('event_date')
  const from = dates.find(d => d.startsWith('gte.'))?.slice(4) ?? (params.get('or') ? localTodayISO() : null)
  const to = dates.find(d => d.startsWith('lte.'))?.slice(4) ?? null
  const id = params.get('id')?.slice(3)
  return HttpResponse.json(EVENTS.filter(e => (!id || e.id === id) && (!from || e.event_date >= from) && (!to || e.event_date <= to))
    .sort((a, b) => a.event_date.localeCompare(b.event_date) || a.start_time.localeCompare(b.start_time)))
})

let frameOn = true
let n = 0
beforeEach(() => {
  frameOn = true
  const me = { id: `player-699-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Giorgos Karagounis' }]),
    table('player_details', [{ current_club: null, age_group: 'U16' }]),
    table('squad_players', [{ id: 'sq-699', coach_user_id: 'coach-699', age_group: 'U16', status: 'active' }]),
    table('matches', []), table('coach_assessments', []), table('game_for_family', []), table('game_review_for_family', []),
    table('game_for_player', []), table('event_absences', []), table('report_for_player', []),
    childEvents,
    rpcRows('child_training_attendance', [{ attended: 0, total: 0 }]), rpcRows('child_training_plan', []),
    rpc('family_training_history', () => []), rpc('get_player_invites_for_current_user', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (p_feature === 'player_frame' && frameOn)),
    rpcRows('family_academy', [{ name: 'Trak Test Academy', logo_url: null }]),
    // The coach changed Pressing since the player last opened it.
    rpc('my_tasks', () => [{ task_id: 't-seen', title: 'Pressing', source_type: 'event', source_id: 'e3', answer_kind: 'seen',
      due_at: null, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: true }]),
    rpc('season_plan_for_player', () => []),
  )
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); localStorage.clear() })

const region = (name: string) => screen.findByRole('region', { name }, { timeout: 8000 })

describe('TRAK-699: Coming up', () => {
  it('leaves out cancelled events and stops at 5', () => {
    const events = ['a', 'b', 'x', 'c', 'd', 'e', 'f'].map(id => ({ id, status: id === 'x' ? 'cancelled' as const : 'scheduled' as const }))
    expect(comingUp(events).map(e => e.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(comingUp(events.slice(0, 3)).map(e => e.id)).toEqual(['a', 'b'])
    expect(comingUp([])).toEqual([])
  })
})

describe('TRAK-699: the month, Monday first', () => {
  it('December 2026 starts on a Tuesday and ends on a Thursday', () => {
    const weeks = monthWeeks(new Date(2026, 11, 1))
    expect(weeks).toHaveLength(5)
    expect(weeks[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'])
    expect(weeks[4]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null])
  })
  it('a month starting on a Monday has no blank before the 1st', () => {
    expect(monthWeeks(new Date(2027, 2, 1))[0][0]).toBe('2027-03-01')
  })
})

describe('TRAK-699: Events in the player frame', () => {
  it('switch on: This week, Coming up and the month, in that order, every event at /player/events/<id>', async () => {
    renderApp('/player/events')
    const upcoming = await region('Coming up')
    const rows = await within(upcoming).findAllByRole('link')
    expect(rows.map(row => row.getAttribute('href'))).toEqual(['/player/events/e1', '/player/events/e2', '/player/events/e3', '/player/events/e4', '/player/events/e5'])
    expect(within(upcoming).queryByText('Rondos')).toBeNull()
    expect(within(rows[1]).getByText('Match vs Rehearsal FC (away)')).toBeInTheDocument()
    expect(within(rows[0]).getByText('17:00, Main pitch')).toBeInTheDocument()
    // Changed since last opened: Updated, on that row only.
    expect(within(rows[2]).getByText(/^Updated/)).toBeInTheDocument()
    expect(within(rows[0]).queryByText(/^Updated/)).toBeNull()

    const week = await screen.findByText('This week')
    const month = screen.getByRole('table', { name: format(new Date(), 'MMMM yyyy') })
    expect(week.compareDocumentPosition(upcoming) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(upcoming.compareDocumentPosition(month) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const today = month.querySelector('[data-today]')!
    expect(today.textContent).toContain(`${new Date().getDate()}, today`)
  }, 20_000)

  it('the month: arrows move between months; a cancelled event is struck through and still opens', async () => {
    renderApp('/player/events')
    await region('Coming up')
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }))
    const name = format(lastMonth, 'MMMM yyyy')
    const month = await screen.findByRole('table', { name }, { timeout: 8000 })
    expect(screen.getByRole('region', { name })).toContainElement(month)
    const finishing = await within(month).findByRole('link', { name: new RegExp(`^Finishing, ${format(parseISO(onLastMonth(15)), 'EEEE d MMMM')}, 17:00$`) })
    expect(finishing).toHaveAttribute('href', '/player/events/m1')
    const off = within(month).getByRole('link', { name: /^Match vs Old Rivals \(home\), .*, Cancelled$/ })
    expect(off).toHaveAttribute('href', '/player/events/m2')
    expect(off).toHaveAttribute('data-cancelled')
    expect(off.className).toContain('line-through')
    expect(off).toHaveTextContent('Old Rivals')

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(await screen.findByRole('table', { name: format(new Date(), 'MMMM yyyy') }, { timeout: 8000 })).toBeInTheDocument()
  }, 20_000)

  it("an event's own link opens it over the list", async () => {
    renderApp('/player/events/e2')
    expect(await screen.findByRole('dialog', { name: 'Match vs Rehearsal FC (away)' }, { timeout: 8000 })).toBeInTheDocument()
    // The list stays drawn under it, out of the accessibility tree while the pop-up is open.
    expect(await screen.findByRole('region', { name: 'Coming up', hidden: true })).toBeInTheDocument()
  }, 20_000)

  it("switch off: the route opens today's Home", async () => {
    frameOn = false
    server.use(rpc('my_tasks', () => [{ task_id: 't-1', title: 'Bring your shin pads', source_type: 'manual', source_id: null,
      answer_kind: 'got_it', due_at: `${inDays(2)}T12:00:00Z`, time_zone: 'Asia/Dubai', answered: false, outdated: false, updated: false }]))
    renderApp('/player/events')
    expect(await region('My tasks')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Coming up' })).toBeNull()
    expect(screen.queryByRole('table')).toBeNull()
  }, 20_000)
})
