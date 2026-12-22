// The visitor's internet address, turned into a salted hash. The address itself is never stored.
// No Node imports: this runs inside a Convex mutation.

// Used only when ADDRESS_HASH_SALT is not set. It is public, so set the variable on a live deployment.
const FALLBACK_SALT = 'pocket-check-unset-salt'

/**
 * An IPv6 customer holds a whole /64 and can change the rest at will, so only that part counts.
 * An unknown address is one shared bucket: the limit is never skipped.
 */
export function addressBucket(ip: string | null): string {
  if (!ip) return 'unknown'
  if (!ip.includes(':') || ip.includes('.')) return ip
  const [head = '', tail] = ip.toLowerCase().split('::')
  const front = head ? head.split(':') : []
  const back = tail ? tail.split(':') : []
  const zeros = tail === undefined ? [] : Array<string>(Math.max(0, 8 - front.length - back.length)).fill('0')
  const groups = [...front, ...zeros, ...back]
  return groups.slice(0, 4).map((group) => parseInt(group, 16).toString(16)).join(':')
}

export async function hashAddress(ip: string | null): Promise<string> {
  const salt = process.env.ADDRESS_HASH_SALT || FALLBACK_SALT
  const bytes = new TextEncoder().encode(`${salt}|${addressBucket(ip)}`)
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}
