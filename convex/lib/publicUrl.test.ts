import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { checkPublicUrl } from './publicUrl.ts'

describe('checkPublicUrl', () => {
  it.each([
    'https://example.com',
    'HTTPS://Example.com/path?q=1#top',
    '  https://my-app.convex.site  ',
    'https://8.8.8.8',
    'https://172.32.0.1',
    'https://[2606:4700:4700::1111]/',
  ])('accepts %s', (link) => {
    expect(checkPublicUrl(link).ok).toBe(true)
  })

  it.each([
    '',
    'http://example.com',
    'example.com',
    '//example.com',
    'https:example.com',
    'https:///example.com',
    'ftp://example.com',
    'javascript:alert(1)',
    'https://localhost',
    'https://localhost:3000',
    'https://LOCALHOST./',
    'https://app.localhost',
    'https://printer.local',
    'https://printer.local.',
    'https://db.internal',
    'https://router.home.arpa',
    'https://intranet',
    'https://127.0.0.1',
    'https://2130706433',
    'https://0x7f000001',
    'https://127.1',
    'https://0.0.0.0',
    'https://10.1.2.3',
    'https://172.16.0.1',
    'https://172.31.255.255',
    'https://192.168.1.1',
    'https://169.254.169.254',
    'https://100.64.0.1',
    'https://224.0.0.1',
    'https://[::1]',
    'https://[::]',
    'https://[fe80::1]',
    'https://[fd00::1]',
    'https://[::ffff:127.0.0.1]',
    'https://[64:ff9b::7f00:1]',
    'https://[2002:7f00:1::]',
    'https://[2001:db8::1]',
    'https://user@example.com',
    'https://user:secret@example.com',
    'https://exa mple.com',
    'https://exam\nple.com',
    'https://example.com\\@localhost',
    `https://example.com/${'a'.repeat(2100)}`,
  ])('refuses %j', (link) => {
    expect(checkPublicUrl(link).ok).toBe(false)
  })

  const byte = fc.integer({ min: 0, max: 255 })

  it('refuses every address in the private and loopback IPv4 ranges', () => {
    const privateAddress = fc.oneof(
      fc.tuple(fc.constant(10), byte, byte, byte),
      fc.tuple(fc.constant(127), byte, byte, byte),
      fc.tuple(fc.constant(172), fc.integer({ min: 16, max: 31 }), byte, byte),
      fc.tuple(fc.constant(192), fc.constant(168), byte, byte),
      fc.tuple(fc.constant(169), fc.constant(254), byte, byte),
    )
    fc.assert(
      fc.property(privateAddress, (parts) => {
        expect(checkPublicUrl(`https://${parts.join('.')}/`).ok).toBe(false)
      }),
    )
  })

  it('only ever accepts https links without credentials, whatever the input', () => {
    const anyLink = fc.oneof(
      fc.string(),
      fc.webUrl({ validSchemes: ['http', 'https'], authoritySettings: { withUserInfo: true, withIPv4: true, withPort: true } }),
    )
    fc.assert(
      fc.property(anyLink, (link) => {
        const result = checkPublicUrl(link)
        if (!result.ok) return
        const parsed = new URL(result.url)
        expect(parsed.protocol).toBe('https:')
        expect(parsed.username + parsed.password).toBe('')
      }),
    )
  })
})
