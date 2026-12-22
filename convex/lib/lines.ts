// The "things that must work": up to three, each trimmed, at most 140 characters. None is allowed.
import { MAX_LINE_LENGTH, MAX_LINES } from './config.ts'

export type LinesCheck = { ok: true; lines: string[] } | { ok: false; reason: string }

export function cleanLines(input: readonly string[]): LinesCheck {
  const lines = input.map((line) => line.trim()).filter((line) => line !== '')
  if (lines.length > MAX_LINES) return { ok: false, reason: `Write at most ${MAX_LINES} lines.` }
  if (lines.some((line) => line.length > MAX_LINE_LENGTH)) {
    return { ok: false, reason: `Keep each line to ${MAX_LINE_LENGTH} characters or fewer.` }
  }
  return { ok: true, lines }
}
