import { describe, expect, it, vi } from 'vitest'
import { checkSite, NOT_FOUND, NOT_PUBLIC, NO_ANSWER, type FetchHead, type Lookup } from './preflight.ts'
import { isPublicAddress } from './publicUrl.ts'

const names: Record<string, string[]> = {
  'good.example': ['93.184.215.14', '2606:4700:4700::1111'],
  'mixed.example': ['93.184.215.14', '10.0.0.5'],
  'loop.example': ['127.0.0.1'],
  'link.example': ['fe80::1'],
}
const lookup: Lookup = async (host) => {
  const found = names[host]
  if (!found) throw new Error('ENOTFOUND')
  return found
}
const answers =
  (status: number, location: string | null = null): FetchHead =>
  async () => ({ status, location })

describe('the link check', () => {
  it.each([200, 404, 500])('accepts a site that answers %i', async (status) => {
    expect(await checkSite('https://good.example/', lookup, answers(status))).toEqual({ ok: true })
  })

  it.each(['mixed', 'loop', 'link'])('refuses %s.example, which resolves to a private address', async (name) => {
    const fetchHead = vi.fn(answers(200))
    expect(await checkSite(`https://${name}.example/`, lookup, fetchHead)).toEqual({ ok: false, reason: NOT_PUBLIC })
    expect(fetchHead).not.toHaveBeenCalled()
  })

  it('refuses a name that does not exist', async () => {
    expect(await checkSite('https://nope.example/', lookup, answers(200))).toEqual({ ok: false, reason: NOT_FOUND })
  })

  it.each(['https://loop.example/', 'http://good.example/', 'https://127.0.0.1/'])(
    'refuses a redirect to %s',
    async (location) => {
      expect((await checkSite('https://good.example/', lookup, answers(302, location))).ok).toBe(false)
    },
  )

  it('follows a redirect to another public page', async () => {
    let hop = 0
    const fetchHead: FetchHead = async () => (hop++ === 0 ? { status: 301, location: '/home' } : { status: 200, location: null })
    expect(await checkSite('https://good.example/', lookup, fetchHead)).toEqual({ ok: true })
  })

  it('gives up on endless redirects', async () => {
    expect((await checkSite('https://good.example/', lookup, answers(302, '/again'))).ok).toBe(false)
  })

  it('says the site did not answer when it takes too long or the connection fails', async () => {
    const never: FetchHead = () => new Promise(() => undefined)
    const broken: FetchHead = async () => {
      throw new Error('ECONNRESET')
    }
    expect(await checkSite('https://good.example/', lookup, never, 20)).toEqual({ ok: false, reason: NO_ANSWER })
    expect(await checkSite('https://good.example/', lookup, broken)).toEqual({ ok: false, reason: NO_ANSWER })
  })

  it.each(['::1', '::ffff:10.0.0.1', '169.254.169.254', '192.168.0.1', 'fd12::1', 'not-an-address'])(
    'treats %s as not public',
    (address) => expect(isPublicAddress(address)).toBe(false),
  )
})
