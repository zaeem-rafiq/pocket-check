import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { cleanLines, forAgent } from './lines.ts'

describe('cleanLines', () => {
  it('accepts no lines, and exactly 140 characters', () => {
    expect(cleanLines([])).toEqual({ ok: true, lines: [] })
    expect(cleanLines([` ${'x'.repeat(140)} `]).ok).toBe(true)
    expect(cleanLines(['x'.repeat(141)]).ok).toBe(false)
  })

  it.each(['{{name}}', 'ends }}', '{"{joined by a quote'])('refuses %s', (line) => {
    expect(cleanLines([line])).toEqual({ ok: false, reason: 'A line cannot contain {{ or }}.' })
  })

  it('takes a line of quotes only as blank', () => {
    expect(cleanLines(['"``"', 'a { b }'])).toEqual({ ok: true, lines: ['a { b }'] })
  })

  it('whatever the input, the agent gets no quote, backtick or line break', () => {
    fc.assert(fc.property(fc.string({ unit: 'binary' }), (line) => {
      expect(forAgent(line)).not.toMatch(/["`\r\n]/)
    }))
  })

  it('whatever the input, accepted lines are at most 3, trimmed, not blank and at most 140 long', () => {
    fc.assert(
      fc.property(fc.array(fc.string({ maxLength: 200 }), { maxLength: 6 }), (input) => {
        const result = cleanLines(input)
        if (!result.ok) return
        expect(result.lines.length).toBeLessThanOrEqual(3)
        for (const line of result.lines) {
          expect(line).toBe(line.trim())
          expect(line.length).toBeGreaterThan(0)
          expect(line.length).toBeLessThanOrEqual(140)
        }
      }),
    )
  })
})
