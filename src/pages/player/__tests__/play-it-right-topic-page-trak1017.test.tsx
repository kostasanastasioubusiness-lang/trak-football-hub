/**
 * TRAK-1017 (Play It Right, new look 6/15, index TRAK-1011): a topic's own page, before it's played. Its card says its
 * area, its name, the idea and why it matters (never the idea's words twice), and Play; then what good looks like and
 * what to be careful of. Play opens the lesson at the first round not played; a finished topic says Done, and Play again
 * opens it at the first round, saving nothing new. A topic above the player's age, or Goalkeeping for an outfield
 * player, opens Play It Right instead. A safety topic says who to call; Ask for help never says Done. The way back on a
 * phone is to Play It Right. Footballers.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows, SUPABASE_URL } from '../../../../tests/msw/supabase'
import { loadCurriculum, topicById, type Topic } from '@/lib/library/curriculum'

const PLAY_IT_RIGHT = '/player/development/play-it-right'

let n = 0
/** A player with `played` saved, born `born` (none on file: the youngest's topics), in goal or not; the topic's page. */
async function open(id: string, { played = [] as string[], born = null as string | null, position = 'Midfielder' } = {}) {
  const me = { id: `player-1017-${++n}` }
  signInAs(me)
  const writes: string[] = []
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role: 'player', full_name: 'Alessia Russo' }]),
    table('player_details', [{ current_club: null, age_group: 'U16', date_of_birth: born }]),
    table('squad_players', [{ id: 'sq-1017', coach_user_id: 'coach-1017', age_group: 'U16', status: 'active', position }]),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpc('family_feature_on', ({ p_feature }) => ['family_look', 'player_frame'].includes(p_feature as string)),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
    rpc('my_help_contacts', () => [{ contact_name: null, contact_phone: null, helpline_name: null, helpline_phone: null, emergency_phone: '112', ambulance_phone: '112' }]),
    table('play_it_right_best', []),
    table('play_it_right_played', played.map(moment_id => ({ moment_id }))),
    http.all(`${SUPABASE_URL}/rest/v1/play_it_right_played`, ({ request }) => { writes.push(request.method); return new HttpResponse(null, { status: 201 }) }),
  )
  const topic = topicById(await loadCurriculum(), id)!
  renderApp(`${PLAY_IT_RIGHT}/topic/${id}`)
  return { topic, writes }
}
const card = (topic: Topic) => screen.findByRole('region', { name: topic.name }, { timeout: 8000 })
const roundTitle = (round: Topic['rounds'][number]) => ('title' in round ? round.title : '')

afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear() })

describe('TRAK-1017: a topic’s own page', () => {
  it('Beating a player: its area, name, idea, why it matters, Play, and what good looks like; the way back is to Play It Right', async () => {
    const { topic } = await open('tec03')
    const page = await card(topic)
    expect(within(page).getByText('Technical')).toBeInTheDocument()
    expect(within(page).getByRole('heading', { name: topic.name, level: 2 })).toBeInTheDocument()
    expect(within(page).getByText(topic.idea)).toBeInTheDocument()
    expect(within(page).getByText(topic.why)).toBeInTheDocument()
    expect(within(page).getByRole('button', { name: 'Play' })).toBeInTheDocument()
    expect(within(page).queryByText('Done')).toBeNull()
    const good = within(screen.getByRole('region', { name: 'What good looks like' })).getAllByRole('listitem').map(li => li.textContent)
    expect(good).toEqual(topic.good.map(g => g[0].toUpperCase() + g.slice(1)))
    expect(screen.getByRole('link', { name: 'Play It Right' })).toHaveAttribute('href', PLAY_IT_RIGHT)
    // No Development tabs on a topic's page: it's a page one step in.
    expect(screen.queryByRole('tab', { name: 'Objectives' })).toBeNull()
  })

  it('Why it matters never repeats the idea word for word: the same line shows once; a why that starts with it keeps only the rest', async () => {
    const same = await open('att07')
    await card(same.topic)
    expect(same.topic.why).toBe(same.topic.idea)
    expect(screen.getAllByText(same.topic.idea)).toHaveLength(1)
    cleanup()

    const starts = await open('att13')
    const page = await card(starts.topic)
    expect(within(page).getByText(starts.topic.idea)).toBeInTheDocument()
    expect(within(page).getByText('Then it feels like winning.')).toBeInTheDocument()
  })

  it('Play opens the lesson at the first round not played', async () => {
    const c = await loadCurriculum(), rounds = topicById(c, 'tec05')!.rounds
    const { topic } = await open('tec05', { played: [rounds[0].id, rounds[1].id] })
    await userEvent.click(within(await card(topic)).getByRole('button', { name: 'Play' }))
    expect(await screen.findByRole('heading', { name: roundTitle(rounds[2]), level: 2 }, { timeout: 8000 })).toBeInTheDocument()
    expect(window.location.pathname).toBe(`${PLAY_IT_RIGHT}/topic/tec05/play`)
  })

  it('Finished (every round but the practice played): it says Done, and Play again opens the first round, un-saving nothing', async () => {
    const c = await loadCurriculum(), rounds = topicById(c, 'tec05')!.rounds
    const { topic, writes } = await open('tec05', { played: rounds.filter(r => r.type !== 'do').map(r => r.id) })
    const page = await card(topic)
    expect(within(page).getByText('Done')).toBeInTheDocument()
    await userEvent.click(within(page).getByRole('button', { name: 'Play again' }))
    expect(await screen.findByRole('heading', { name: roundTitle(rounds[0]), level: 2 }, { timeout: 8000 })).toBeInTheDocument()
    expect(writes).toEqual([])
  })

  it('A topic above the player’s age opens Play It Right instead; at that age it opens', async () => {
    await open('tec07')
    await waitFor(() => expect(window.location.pathname).toBe(PLAY_IT_RIGHT), { timeout: 8000 })
    cleanup()

    const twelve = new Date(new Date().getFullYear() - 12, 0, 1).toISOString().slice(0, 10)
    const { topic } = await open('tec07', { born: twelve })
    await card(topic)
    expect(window.location.pathname).toBe(`${PLAY_IT_RIGHT}/topic/tec07`)
  })

  it('Goalkeeping opens Play It Right for an outfield player, and its page for a goalkeeper', async () => {
    await open('tec13')
    await waitFor(() => expect(window.location.pathname).toBe(PLAY_IT_RIGHT), { timeout: 8000 })
    cleanup()

    const { topic } = await open('tec13', { position: 'Goalkeeper' })
    await card(topic)
  })

  it('A safety topic: its care line as a warning, and who to call; Ask for help never says Done', async () => {
    const { topic } = await open('phy14')
    await card(topic)
    expect(topic.alwaysOpen && topic.care).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Who to call' })).toBeInTheDocument()
    expect(screen.getByText(topic.care!)).toBeInTheDocument()
    cleanup()

    const c = await loadCurriculum()
    const help = await open('att17', { played: topicById(c, 'att17')!.rounds.map(r => r.id) })
    const page = await card(help.topic)
    expect(within(page).queryByText('Done')).toBeNull()
    expect(within(page).getByRole('button', { name: 'Play' })).toBeInTheDocument()
  })
})
