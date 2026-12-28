// The "things that must work": up to three, each trimmed, at most 140 characters. None is allowed.
import { MAX_LINE_LENGTH, MAX_LINES } from './config.ts'

export type LinesCheck = { ok: true; lines: string[] } | { ok: false; reason: string }

/** A line as the agent gets it: one line, with nothing that could close the quotation around it. */
export const forAgent = (line: string) =>
  line.replace(/[\r\n\p{Zl}\p{Zp}]+/gu, ' ').replace(/["`]/g, '').trim()

export function cleanLines(input: readonly string[]): LinesCheck {
  const lines = input.map((line) => line.trim()).filter((line) => forAgent(line) !== '')
  // Revyl reads {{name}} as a variable. Checked after quotes are removed, which could join two braces.
  if (lines.some((line) => /\{\{|\}\}/.test(forAgent(line)))) {
    return { ok: false, reason: 'A line cannot contain {{ or }}.' }
  }
  if (lines.length > MAX_LINES) return { ok: false, reason: `Write at most ${MAX_LINES} lines.` }
  if (lines.some((line) => line.length > MAX_LINE_LENGTH)) {
    return { ok: false, reason: `Keep each line to ${MAX_LINE_LENGTH} characters or fewer.` }
  }
  return { ok: true, lines }
}

/** Lines written by a page reader, which are untrusted: cleaned, checked one by one, unique, at most three. */
export function suggestedLines(input: readonly unknown[]): string[] {
  const kept = new Set<string>()
  for (const item of input) {
    if (typeof item !== 'string') continue
    const checked = cleanLines([forAgent(item)])
    if (checked.ok) for (const line of checked.lines) kept.add(line)
    if (kept.size === MAX_LINES) break
  }
  return [...kept]
}
