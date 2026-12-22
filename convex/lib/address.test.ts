import { describe, expect, it } from 'vitest'
import { addressBucket } from './address.ts'

describe('addressBucket', () => {
  it('keeps an IPv4 address whole and cuts IPv6 to its /64', () => {
    expect(addressBucket('203.0.113.7')).toBe('203.0.113.7')
    expect(addressBucket('2001:DB8:1:2:aaaa::1')).toBe(addressBucket('2001:0db8:0001:0002:bbbb:cccc:dddd:eeee'))
    expect(addressBucket('2001:db8::1')).toBe('2001:db8:0:0')
    expect(addressBucket('2001:db8:1:3::1')).not.toBe(addressBucket('2001:db8:1:2::1'))
    expect(addressBucket('::ffff:203.0.113.7')).toBe('::ffff:203.0.113.7')
    expect(addressBucket(null)).toBe('unknown')
  })
})
