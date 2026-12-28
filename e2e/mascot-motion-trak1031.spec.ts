import { expect, test, type Page } from '@playwright/test'

// Vite loads the real drawing code without a player account. Advance one frame
// at a time so a briefly obscured hand can't pass by chance in a screenshot.
type Region = [name: string, part: 'skin' | 'sole', left: number, top: number, right: number, bottom: number]

async function sample(page: Page, move: string, ticks: number, regions: Region[], still = false) {
  await page.route('**/mascot-test', route => route.fulfill({
    contentType: 'text/html', body: '<canvas style="width:164px;height:94px"></canvas>',
  }))
  await page.goto('/mascot-test')
  await page.emulateMedia({ reducedMotion: still ? 'reduce' : 'no-preference' })
  return page.evaluate(async ({ path, move, ticks, regions }) => {
    const { animate } = await import(path)
    const cv = document.querySelector('canvas')!
    const ctx = cv.getContext('2d')!
    let next: FrameRequestCallback
    window.requestAnimationFrame = callback => { next = callback; return 1 }
    const stop = animate(cv, { move })
    const colours = { skin: [0xffbb81, 0xf19358], sole: [0xcfe5d9] }
    const frames: Record<string, number>[] = []
    for (let tick = 0; tick <= ticks; tick++) {
      next!(1000 + tick * 1000 / 24)
      const pixels = ctx.getImageData(0, 0, cv.width, cv.height).data
      const counts: Record<string, number> = {}
      for (const [name, part, left, top, right, bottom] of regions) {
        let count = 0
        for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
          const i = (y * cv.width + x) * 4
          if (colours[part].includes(pixels[i] * 65536 + pixels[i + 1] * 256 + pixels[i + 2])) count++
        }
        counts[name] = count
      }
      frames.push(counts)
    }
    stop()
    return frames
  }, { path: '/src/components/player/play-it-right/pixel-art.ts', move, ticks, regions })
}

test('both arms and both boots stay visible through two dribbling strides', async ({ page }) => {
  const frames = await sample(page, 'tec02', 32, [
    ['left', 'skin', 33, 46, 58, 68], ['right', 'skin', 80, 46, 100, 68],
    ['rear', 'sole', 42, 68, 66, 86], ['front', 'sole', 66, 68, 85, 86],
  ])
  const missing = frames.flatMap(({ left, right, rear, front }, i) =>
    Math.min(left, right) < 6 || Math.min(rear, front) < 2 ? [i] : [])
  expect(missing).toEqual([])
  expect(frames.slice(16)).toEqual(frames.slice(0, 17))
  expect(new Set(frames.slice(0, 16).map(f => JSON.stringify(f))).size).toBeGreaterThan(8)
})

test('both hands stay planted and the boots remain separate throughout a press-up', async ({ page }) => {
  const frames = await sample(page, 'att01', 44, [
    ['nearHand', 'skin', 91, 79, 101, 85], ['farHand', 'skin', 111, 77, 121, 83],
    ['farBoot', 'sole', 39, 69, 49, 82], ['nearBoot', 'sole', 50, 73, 60, 86],
  ])
  for (const frame of frames) for (const count of Object.values(frame)) expect(count).toBeGreaterThan(3)
  expect(frames.at(-1)).toEqual(frames[0])
})

test('the reduced-motion throw-in keeps both arms visible alongside the head', async ({ page }) => {
  const frames = await sample(page, 'tac16', 24, [
    ['left', 'skin', 17, 24, 26, 42], ['right', 'skin', 57, 24, 66, 42],
  ], true)
  expect(Math.min(frames[0].left, frames[0].right)).toBeGreaterThan(12)
  for (const frame of frames) expect(frame).toEqual(frames[0])
})
