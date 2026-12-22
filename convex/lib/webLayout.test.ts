// The measurement on a small fake session and a fake Chrome connection. NOT VERIFIED AGAINST REVYL.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MOVED_AWAY, measureSite } from './webLayout.ts'

const chrome = vi.hoisted(() => ({
  url: 'https://example.com/',
  connectFails: false,
  evaluateFails: false,
  noPage: false,
  disconnectFails: false,
}))

vi.mock('playwright-core', () => ({
  chromium: {
    connectOverCDP: async () => {
      if (chrome.connectFails) throw new Error('no connection')
      const page = {
        waitForLoadState: async () => undefined,
        waitForTimeout: async () => undefined,
        url: () => chrome.url,
        evaluate: async () => {
          if (chrome.evaluateFails) throw new Error('evaluate failed')
          return { sidewaysPx: 3, smallTargets: 1 }
        },
      }
      return {
        contexts: () => [{ pages: () => (chrome.noPage ? [] : [page]) }],
        close: async () => {
          if (chrome.disconnectFails) throw new Error('disconnect failed')
        },
      }
    },
  },
}))

beforeEach(() => {
  Object.assign(chrome, {
    url: 'https://example.com/',
    connectFails: false,
    evaluateFails: false,
    noPage: false,
    disconnectFails: false,
  })
})

const lookup = async (host: string) => [host === 'inside.example' ? '10.0.0.5' : '93.184.215.14']

async function measure(cdpFails = false) {
  const close = vi.fn(async () => undefined)
  const result = await measureSite(
    async () => ({
      cdp: async () => {
        if (cdpFails) throw new Error('no address')
        return { url: 'wss://chrome.example' }
      },
      close,
    }),
    lookup,
  )
  return { result, closed: close.mock.calls.length }
}

describe('measureSite', () => {
  it('measures and closes the session', async () => {
    expect(await measure()).toEqual({ result: { ok: true, sidewaysPx: 3, smallTargets: 1 }, closed: 1 })
  })

  it('keeps the measurement when disconnecting fails', async () => {
    chrome.disconnectFails = true
    expect(await measure()).toMatchObject({ result: { ok: true }, closed: 1 })
  })

  it.each([
    ['no CDP address', {}, true],
    ['no connection', { connectFails: true }, false],
    ['no page', { noPage: true }, false],
    ['Chrome error page', { url: 'chrome-error://chromewebdata/' }, false],
    ['failed measurement', { evaluateFails: true }, false],
  ])('closes the session after %s', async (_name, state, cdpFails) => {
    Object.assign(chrome, state)
    expect(await measure(cdpFails)).toMatchObject({ result: { ok: false }, closed: 1 })
  })

  it.each(['https://127.0.0.1/', 'https://inside.example/', 'https://router.local/'])(
    'gives no numbers when the page ends up at %s, and closes',
    async (url) => {
      chrome.url = url
      expect(await measure()).toEqual({ result: { ok: false, reason: MOVED_AWAY }, closed: 1 })
    },
  )

  it('reports a browser that did not start', async () => {
    const result = await measureSite(async () => {
      throw new Error('no session')
    }, lookup)
    expect(result.ok).toBe(false)
  })
})
