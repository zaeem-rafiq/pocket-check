// Made-up runs for tests only. Nothing here is a real result, and no build but the test one has it.
import type { BoardRow, RunView } from '../data/backend.ts'

const screen = (label: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="390" height="844"><rect width="390" height="844" fill="#eef0f7"/><text x="195" y="400" font-family="sans-serif" font-size="34" text-anchor="middle" fill="#3a3d47">TEST DATA</text><text x="195" y="450" font-family="sans-serif" font-size="26" text-anchor="middle" fill="#3a3d47">${label}</text></svg>`,
  )}`

export const SAMPLE_LINES = [
  'The sign-up button is visible without scrolling',
  'The pricing page opens from the menu',
  'Adding an item shows it in the list',
]

export type SampleName =
  | 'checking'
  | 'queued'
  | 'refused'
  | 'starting'
  | 'live'
  | 'layout-only'
  | 'phone-failed'
  | 'done'
  | 'passed'
  | 'did-not-finish'

const results = (platform: 'ios' | 'android', outcomes: RunView['results'][number]['outcome'][]) =>
  outcomes.map((outcome, line) => ({
    platform,
    line,
    outcome,
    reason: outcome === 'failed' ? 'The menu opened, but no Pricing link was visible.' : '',
    shotUrl: screen(`${platform} step ${line + 1}`),
  }))

export function sampleRun(name: SampleName): RunView {
  const now = Date.now()
  const phone = (label: string) => ({ state: 'done' as const, step: null, shotUrl: screen(label) })
  const run: RunView = {
    id: name,
    url: 'https://latchbox.example/',
    lines: [...SAMPLE_LINES],
    status: 'done',
    message: null,
    position: null,
    createdAt: now - 80_000,
    startedAt: now - 72_000,
    finishedAt: now,
    phones: { ios: phone('ios'), android: phone('android') },
    layout: { state: 'measured', sidewaysPx: 34, smallTargets: 2 },
    results: [...results('ios', ['passed', 'passed', 'passed']), ...results('android', ['passed', 'failed', 'passed'])],
  }
  const unfinished = { status: 'running' as const, finishedAt: null, startedAt: now - 48_000 }
  const blank = { state: 'starting' as const, step: null, shotUrl: null }
  switch (name) {
    case 'done':
      return run
    case 'passed':
      return {
        ...run,
        layout: { state: 'measured', sidewaysPx: 0, smallTargets: 0 },
        results: [...results('ios', ['passed', 'passed', 'passed']), ...results('android', ['passed', 'passed', 'passed'])],
      }
    case 'live':
      return {
        ...run,
        ...unfinished,
        phones: {
          ios: { state: 'running', step: { line: 2, phase: 'trying' }, shotUrl: screen('ios live') },
          android: { state: 'running', step: { line: 1, phase: 'checking' }, shotUrl: screen('android live') },
        },
        results: [...results('ios', ['passed', 'passed']), ...results('android', ['passed', 'failed'])],
      }
    case 'starting':
      return { ...run, ...unfinished, phones: { ios: blank, android: blank }, layout: { state: 'pending' }, results: [] }
    case 'layout-only':
      return {
        ...run,
        ...unfinished,
        lines: [],
        results: [],
        layout: { state: 'pending' },
        phones: {
          ios: { state: 'running', step: null, shotUrl: screen('ios') },
          android: { state: 'running', step: null, shotUrl: screen('android') },
        },
      }
    case 'phone-failed':
      return {
        ...run,
        ...unfinished,
        layout: { state: 'pending' },
        phones: {
          ios: { state: 'running', step: { line: 2, phase: 'trying' }, shotUrl: screen('ios live') },
          android: { state: 'did_not_start', step: null, shotUrl: null },
        },
        results: [
          ...results('ios', ['passed', 'passed']),
          ...results('android', ['could_not_test', 'could_not_test', 'could_not_test']).map((result) => ({
            ...result,
            reason: 'The testing service had a problem, so this line could not be tested.',
            shotUrl: '',
          })),
        ],
      }
    case 'did-not-finish':
      return {
        ...run,
        status: 'did_not_finish',
        message: 'Neither phone could open the link. No result was recorded, and nothing here counts as a pass or a fail.',
        results: [],
        layout: { state: 'could_not_test' },
      }
    case 'checking':
    case 'queued':
    case 'refused':
      return {
        ...run,
        status: name,
        position: name === 'queued' ? 2 : null,
        message:
          name === 'refused' ? 'The site did not answer within 20 seconds. Open it in your own browser, then try again.' : null,
        startedAt: null,
        finishedAt: null,
        results: [],
        layout: { state: 'pending' },
        phones: { ios: { ...blank, state: 'waiting' }, android: { ...blank, state: 'waiting' } },
      }
  }
}

export const SAMPLE_BOARD: BoardRow[] = Array.from({ length: 6 }, (_, i) => ({
  name: `Test entry ${i + 1}`,
  url: `https://entry-${i + 1}.example/`,
  sidewaysPx: i % 3 === 1 ? 34 : 0,
  smallTargets: i % 3 === 1 ? 2 : 0,
  measuredAt: Date.UTC(2026, 11, 22, 12),
}))
