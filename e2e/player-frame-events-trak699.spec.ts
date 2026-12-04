import { test, expect, type BrowserContext } from '@playwright/test'

// TRAK-699 (Player frame 5/14, index TRAK-690): Events in the player frame, in a real browser on a laptop (1440×900)
// and a phone (390×844): This week, Coming up and the month in one column; Coming up leaves out a cancelled event; the
// month marks today and strikes a cancelled event through; an event opens over the list at /player/events/<id> and
// Escape closes it back; nothing scrolls sideways. Production build, synthetic intercepted backend.
const PLAYER = '97699000-0000-4000-8000-000000000001'
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA') }
const training = (id: string, event_date: string, title: string, extra: Record<string, unknown> = {}) =>
  ({ id, event_type: 'training', title, event_date, start_time: '17:00:00', status: 'scheduled', sequence: 1, venue: 'Main pitch', ...extra })
const EVENTS = [
  training('e0', day(0), 'Passing'),
  training('e-off', day(0), 'Rondos', { status: 'cancelled', start_time: '19:00:00' }),
  { id: 'e2', event_type: 'match', title: null, event_date: day(2), start_time: '15:00:00', status: 'scheduled', sequence: 1, opponent: 'Rehearsal FC', home_away: 'away' },
  training('e3', day(3), 'Pressing'),
  training('e4', day(4), 'Crossing'),
  training('e5', day(5), 'Shooting'),
  training('e6', day(6), 'Set pieces'),
]

async function backend(context: BrowserContext, unexpected: string[]) {
  const user = { id: PLAYER, email: 'player@events699.test', email_confirmed_at: '2026-10-01T00:00:00Z',
    created_at: '2026-10-01T00:00:00Z', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} }
  const exp = Math.floor(Date.now() / 1000) + 3600
  const token = [{ alg: 'HS256', typ: 'JWT' }, { sub: PLAYER, exp, role: 'authenticated' }]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.') + '.synthetic'
  await context.addInitScript(session => localStorage.setItem('sb-xbykbqolvqyqmipikuae-auth-token', JSON.stringify(session)),
    { access_token: token, refresh_token: 'synthetic-events699-refresh', expires_in: 3600, expires_at: exp, token_type: 'bearer', user })
  const rows: Record<string, unknown> = {
    '/rest/v1/profiles': [{ user_id: PLAYER, id: PLAYER, role: 'player', full_name: 'Synthetic Player' }],
    '/rest/v1/squad_players': [{ id: 'sq-699', coach_user_id: 'coach-699', age_group: 'U16', status: 'active' }],
    '/rest/v1/rpc/my_consent_status': { required: false, granted: true, invited_parent: null },
    '/rest/v1/rpc/my_session_is_live': true,
    '/rest/v1/rpc/feature_on': false,
    '/rest/v1/rpc/family_academy': [{ name: 'Trak Test Academy', logo_url: null }],
  }
  await context.route('**/*', async route => {
    const req = route.request(), url = new URL(req.url())
    if (url.origin === 'http://127.0.0.1:4189') return route.continue()
    if (url.hostname === 'fonts.googleapis.com') return route.fulfill({ contentType: 'text/css', body: '' })
    const json = (body: unknown) => route.fulfill({ contentType: 'application/json', body: JSON.stringify(body), headers: { 'content-range': '0-0/1' } })
    if (url.hostname !== 'xbykbqolvqyqmipikuae.supabase.co') { unexpected.push(req.url()); return route.abort() }
    const path = url.pathname
    if (path === '/auth/v1/user') return json(user)
    if (path === '/rest/v1/telemetry_events') return route.fulfill({ status: 201, body: '' })
    if (path === '/rest/v1/rpc/family_feature_on') return json(['events', 'family_look', 'player_frame'].includes(req.postDataJSON()?.p_feature))
    if (path === '/rest/v1/rpc/child_events') {
      // As PostgREST would: from today on (`or`), a date range, or one id.
      const dates = url.searchParams.getAll('event_date')
      const from = dates.find(d => d.startsWith('gte.'))?.slice(4) ?? (url.searchParams.get('or') ? day(0) : null)
      const to = dates.find(d => d.startsWith('lte.'))?.slice(4) ?? null
      const id = url.searchParams.get('id')?.slice(3)
      return json(EVENTS.filter(e => (!id || e.id === id) && (!from || e.event_date >= from) && (!to || e.event_date <= to)))
    }
    if (path in rows) return json(rows[path])
    // Every other read is empty.
    if (path.startsWith('/rest/v1/')) return json(req.method() === 'GET' || path.startsWith('/rest/v1/rpc/') ? [] : null)
    unexpected.push(`${req.method()} ${path}`)
    return route.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Unmocked request blocked"}' })
  })
}

for (const [width, height, label] of [[1440, 900, 'laptop'], [390, 844, 'phone']] as const) {
  test(`Events in the player frame, on a ${label}: the week, Coming up and the month; an event over its list`, async ({ page, context }) => {
    const unexpected: string[] = [], errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width, height })
    await backend(context, unexpected)
    await page.goto('/player/events')

    const upcoming = page.getByRole('region', { name: 'Coming up' })
    const rows = upcoming.getByRole('link')
    await expect(rows.first()).toBeVisible({ timeout: 15_000 })
    // Five, soonest first, the cancelled one left out.
    await expect(rows).toHaveCount(5)
    await expect(upcoming).not.toContainText('Rondos')
    await expect(rows.first()).toContainText('Passing')

    const monthName = new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
    const month = page.getByRole('table', { name: monthName })
    await expect(month).toBeVisible()
    const today = month.locator('[data-today]')
    await expect(today).toContainText(String(new Date().getDate()))
    const off = today.getByRole('link', { name: /^Rondos, .*, Cancelled$/ })
    await expect(off).toHaveCSS('text-decoration-line', 'line-through')

    // One column, in order: the week, Coming up, the month.
    const week = page.getByText('This week', { exact: true }).first()
    const [w, u, m] = await Promise.all([week, upcoming, month].map(async part => (await part.boundingBox())!))
    expect(u.y, 'Coming up below This week').toBeGreaterThan(w.y)
    expect(m.y, 'the month below Coming up').toBeGreaterThan(u.y)
    expect(Math.abs(m.x - u.x), 'one column').toBeLessThan(2)
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)

    // Over its list, at its own link; Escape closes it back to the list.
    await rows.nth(1).click()
    const dialog = page.getByRole('dialog', { name: 'Match vs Rehearsal FC (away)' })
    await expect(dialog).toBeVisible()
    await expect(page).toHaveURL(/\/player\/events\/e2$/)
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page).toHaveURL(/\/player\/events$/)

    // A month's event opens the same way, a cancelled one too.
    await off.click()
    await expect(page.getByRole('dialog', { name: 'Rondos' })).toBeVisible()
    await expect(page).toHaveURL(/\/player\/events\/e-off$/)

    // The month moves on and back.
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Next month' }).click()
    await expect(page.getByRole('region', { name: monthName })).toHaveCount(0)
    await page.getByRole('button', { name: 'Previous month' }).click()
    await expect(month).toBeVisible()

    expect(unexpected).toEqual([])
    expect(errors).toEqual([])
  })
}
