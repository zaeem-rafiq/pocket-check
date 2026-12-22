// Which links a visitor may submit: public https addresses only.
// No Node imports, so the same rule can run in the browser, in Convex and in scripts.
// A public name whose DNS record points at a private address is caught by lib/preflight.ts, not here.

export type UrlCheck = { ok: true; url: string } | { ok: false; reason: string }

const MAX_LENGTH = 2048
const PRIVATE_NAME_ENDINGS = ['localhost', 'local', 'internal', 'home.arpa']

/** True for IPv4 ranges that are not public: private, loopback, link-local, reserved, multicast. */
function isNonPublicIPv4(host: string): boolean {
  const [a = 0, b = 0, c = 0] = host.split('.').map(Number)
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  )
}

/**
 * Only global unicast (2000::/3) is accepted, which refuses loopback, link-local, unique-local and
 * IPv4-mapped addresses. Teredo, documentation and 6to4 ranges inside it are refused too.
 */
function isNonPublicIPv6(address: string): boolean {
  const [first = '', second = ''] = address.split(':')
  const head = parseInt(first || '0', 16)
  if (head < 0x2000 || head > 0x3fff) return true
  if (head === 0x2002) return true
  return head === 0x2001 && (second === '' || second === '0' || second === 'db8')
}

/** True when an address that a name resolved to is public. */
export function isPublicAddress(address: string): boolean {
  if (/^\d+\.\d+\.\d+\.\d+$/.test(address)) return !isNonPublicIPv4(address)
  return address.includes(':') && !isNonPublicIPv6(address.toLowerCase())
}

export function checkPublicUrl(input: string): UrlCheck {
  const refuse = (reason: string): UrlCheck => ({ ok: false, reason })
  const text = input.trim()
  if (text === '') return refuse('Enter a link.')
  if (text.length > MAX_LENGTH) return refuse('This link is too long.')
  // The URL parser silently drops or rewrites these, so refuse them before it sees them.
  if (/[\s\\\p{Cc}]/u.test(text)) return refuse('A link cannot contain spaces or backslashes.')
  if (!/^https:\/\/[^/]/i.test(text)) return refuse('The link must start with https://')

  let url: URL
  try {
    url = new URL(text)
  } catch {
    return refuse('This is not a valid link.')
  }
  if (url.username !== '' || url.password !== '') return refuse('Remove the user name or password from the link.')

  // The parser has already turned forms such as https://2130706433 into 127.0.0.1.
  const host = url.hostname.toLowerCase().replace(/\.+$/, '')
  const notPublic = 'This address is not public.'
  if (host === '') return refuse(notPublic)
  if (host.startsWith('[')) {
    return isNonPublicIPv6(host.slice(1, -1)) ? refuse(notPublic) : { ok: true, url: url.href }
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host)) {
    return isNonPublicIPv4(host) ? refuse(notPublic) : { ok: true, url: url.href }
  }
  if (!host.includes('.')) return refuse(notPublic)
  if (PRIVATE_NAME_ENDINGS.some((ending) => host === ending || host.endsWith(`.${ending}`))) return refuse(notPublic)
  return { ok: true, url: url.href }
}
