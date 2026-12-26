/**
 * TRAK-982 (design rules, 23 Dec): one page header and one way back on every role. On a phone an opened page has one
 * link back, naming the page it goes to, over one title; a tab page has the person's mark and its name. On a laptop the
 * trail is in the top bar, to the same page, and the page has its title and no back link.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from '../../../../tests/support/render-app'
import { signInAs } from '../../../../tests/support/session'
import { server } from '../../../../tests/msw/server'
import { table, rpc, rpcRows } from '../../../../tests/msw/supabase'
import { SIDE_MENU_QUERY } from '@/lib/side-menu-screen'

const realMatchMedia = window.matchMedia
function screenIs(kind: 'laptop' | 'phone') {
  window.matchMedia = ((query: string) => ({ ...realMatchMedia(query), matches: kind === 'laptop' && query === SIDE_MENU_QUERY })) as typeof window.matchMedia
}
let n = 0
function signIn(role: 'player' | 'parent' | 'club', frame = true) {
  const me = { id: `one-header-${++n}` }
  signInAs(me)
  server.use(
    table('profiles', [{ id: 'p', user_id: me.id, role, full_name: 'Paolo Maldini' }]),
    rpc('family_feature_on', ({ p_feature }) => p_feature === 'family_look' || (frame && p_feature === 'player_frame')),
  )
}

beforeEach(() => {
  server.use(
    table('squad_players', []), table('recognition_awards', []), table('matches', []), table('player_parent_links', []),
    rpcRows('child_events', []), rpc('family_training_history', () => []),
    rpc('my_consent_status', () => ({ required: false, invited_parent: null })),
    rpcRows('family_academy', [{ name: 'Crescent Park', logo_url: null }]),
  )
})
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia; vi.restoreAllMocks(); delete document.documentElement.dataset.layout; localStorage.clear() })

const titles = () => screen.getAllByRole('heading', { level: 1 }).map(h => h.textContent)
const wayBack = () => [...document.querySelectorAll<HTMLAnchorElement>('[data-trail] a')]

describe('TRAK-982: an opened page', () => {
  it.each([
    ['player', true, 'Settings', '/player/profile'],
    ['player', false, 'Profile', '/player/profile'],
    ['parent', false, 'Profile', '/parent/profile'],
  ] as const)('a %s on a phone (player frame: %s): one way back, "%s", over one title, and it goes there', async (role, frame, name, to) => {
    screenIs('phone')
    signIn(role, frame)
    renderApp('/how-it-works')
    await screen.findByRole('heading', { level: 1, name: 'How Trak works' }, { timeout: 5000 })
    await waitFor(() => expect(titles()).toEqual(['How Trak works']))
    expect(wayBack().map(a => a.textContent)).toEqual([name])
    await userEvent.click(wayBack()[0])
    await waitFor(() => expect(window.location.pathname).toBe(to))
    expect(await screen.findByRole('heading', { level: 1, name })).toBeInTheDocument()
  }, 15_000)

  it('a player on a laptop: the trail in the top bar goes to the same page, and the page has its one title', async () => {
    screenIs('laptop')
    signIn('player')
    renderApp('/how-it-works')
    await screen.findByRole('heading', { level: 1, name: 'How Trak works' }, { timeout: 5000 })
    await waitFor(() => expect(titles()).toEqual(['How Trak works']))
    expect(wayBack()).toEqual([])
    expect(await screen.findByRole('link', { name: 'Settings' })).toHaveAttribute('href', '/player/profile')
  }, 15_000)
})

describe('TRAK-982: a tab page', () => {
  it.each(['/player/events', '/player/matches', '/player/stats', '/player/profile'])('%s: the shirt badge comes before the page name', async path => {
    screenIs('phone')
    signIn('player')
    renderApp(path)
    const title = await screen.findByRole('heading', { level: 1 }, { timeout: 5000 })
    expect(title.previousElementSibling).toHaveAttribute('href', '/player/card')
    expect(wayBack()).toEqual([])
  }, 15_000)

  it("the academy's Coaches: its mark, then the page's name", async () => {
    screenIs('phone')
    signIn('club')
    server.use(table('organizations', []), table('coach_details', []))
    renderApp('/club/coaches')
    const title = await screen.findByRole('heading', { level: 1, name: 'Coaches' }, { timeout: 5000 })
    expect(title.previousElementSibling?.textContent).toBe('PM')
  }, 15_000)
})
