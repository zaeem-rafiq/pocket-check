// The measurement runs in a real local Chromium at 390 x 844 on fixture pages.
import { chromium, type Browser } from 'playwright-core'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { measureLayoutInPage, MIN_TARGET_PX } from './layout.ts'

let browser: Browser
beforeAll(async () => {
  browser = await chromium.launch()
}, 30_000)
afterAll(async () => {
  await browser.close()
})

async function measure(body: string, style = '') {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.setContent(
    `<!doctype html><meta name="viewport" content="width=device-width"><style>body{margin:0}${style}</style>${body}`,
  )
  const result = await page.evaluate(measureLayoutInPage, MIN_TARGET_PX)
  await page.close()
  return result
}

const button = (size: string, extra = '') => `<button style="${size};padding:0;border:0;${extra}">b</button>`

describe('layout measurement', () => {
  it('finds nothing wrong on a page that fits, with 44 px targets', async () => {
    expect(await measure(button('width:44px;height:44px'))).toEqual({ sidewaysPx: 0, smallTargets: 0 })
  })

  it('measures how far the page scrolls sideways', async () => {
    expect((await measure('<div style="width:424px;height:10px"></div>')).sidewaysPx).toBe(34)
  })

  it('reports no sideways scroll when the page hides the overflow', async () => {
    const wide = '<div style="width:424px;height:10px"></div>'
    expect((await measure(wide, 'html{overflow-x:hidden}')).sidewaysPx).toBe(0)
    expect((await measure(wide, 'body{overflow-x:hidden}')).sidewaysPx).toBe(0)
  })

  it('counts each kind of small target', async () => {
    const small = 'style="display:inline-block;width:30px;height:30px;padding:0"'
    const body = [
      button('width:43px;height:44px'),
      button('width:44px;height:43px'),
      `<a href="#" ${small}>a</a>`,
      `<input ${small}>`,
      `<select ${small}></select>`,
      `<textarea ${small}></textarea>`,
      `<div role="button" ${small}>d</div>`,
    ].join('')
    expect((await measure(body)).smallTargets).toBe(7)
  })

  it('does not count what a visitor cannot see or tap', async () => {
    const size = 'width:20px;height:20px'
    const body = [
      button(size, 'display:none'),
      button(size, 'visibility:hidden'),
      button(size, 'opacity:0'),
      button(size, 'position:absolute;left:-9999px'),
      button('width:1px;height:1px'),
      `<div style="display:none">${button(size)}</div>`,
      '<input type="hidden"><a>no href</a>',
    ].join('')
    expect((await measure(body)).smallTargets).toBe(0)
  })

  it('sizes a link by what is inside it', async () => {
    const picture = '<a href="#"><span style="display:inline-block;width:200px;height:200px"></span></a>'
    expect((await measure(picture)).smallTargets).toBe(0)
  })
})
