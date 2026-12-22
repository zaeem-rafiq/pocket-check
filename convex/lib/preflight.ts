// The check made before a run is accepted: the name must resolve to public addresses only, and the
// site must answer. Redirects are followed by hand, so each hop gets the same checks.
// Limit: the address could change between this lookup and the request (DNS rebinding).
// The lookup and the fetch are passed in, so this file has no Node import.
import { SITE_TIMEOUT_MS } from './config.ts'
import { checkPublicUrl, isPublicAddress } from './publicUrl.ts'

export type Lookup = (host: string) => Promise<string[]>
export type FetchHead = (url: string, signal: AbortSignal) => Promise<{ status: number; location: string | null }>
export type SiteCheck = { ok: true } | { ok: false; reason: string }

export const NO_ANSWER = 'The site did not answer within 20 seconds. Open it in your own browser, then try again.'
export const NOT_FOUND = 'This site could not be found. Check the spelling of the link.'
export const NOT_PUBLIC = 'This address is not public.'
const MAX_REDIRECTS = 5

export async function checkAddress(url: string, lookup: Lookup): Promise<SiteCheck> {
  const checked = checkPublicUrl(url)
  if (!checked.ok) return { ok: false, reason: checked.reason }
  const host = new URL(checked.url).hostname
  if (host.startsWith('[') || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return { ok: true }
  let addresses: string[]
  try {
    addresses = await lookup(host)
  } catch {
    return { ok: false, reason: NOT_FOUND }
  }
  if (addresses.length === 0) return { ok: false, reason: NOT_FOUND }
  return addresses.every(isPublicAddress) ? { ok: true } : { ok: false, reason: NOT_PUBLIC }
}

export async function checkSite(url: string, lookup: Lookup, fetchHead: FetchHead, timeoutMs = SITE_TIMEOUT_MS): Promise<SiteCheck> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  // One deadline for every lookup and request together.
  const deadline = new Promise<SiteCheck>((resolve) => {
    timer = setTimeout(() => {
      controller.abort()
      resolve({ ok: false, reason: NO_ANSWER })
    }, timeoutMs)
  })
  const follow = async (): Promise<SiteCheck> => {
    let next = url
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const address = await checkAddress(next, lookup)
      if (!address.ok) return address
      let response: Awaited<ReturnType<FetchHead>>
      try {
        response = await fetchHead(next, controller.signal)
      } catch {
        return { ok: false, reason: NO_ANSWER }
      }
      // Any answer counts, an error page too: the visitor's lines then judge what it shows.
      if (response.status < 300 || response.status >= 400 || !response.location) return { ok: true }
      try {
        next = new URL(response.location, next).href
      } catch {
        return { ok: false, reason: 'The site redirects to a link that is not valid.' }
      }
    }
    return { ok: false, reason: 'The site redirects too many times.' }
  }
  try {
    return await Promise.race([follow(), deadline])
  } finally {
    clearTimeout(timer)
  }
}
