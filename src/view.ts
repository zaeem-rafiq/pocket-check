// What the pages say about a run. Plain functions, so the wording rules are unit tested.
import type { Platform, RunView } from './data/backend.ts'

export const PLATFORM_NAMES: Record<Platform, string> = { ios: 'iPhone', android: 'Android' }
export const PLATFORMS: Platform[] = ['ios', 'android']

export type Ring = 'ok' | 'bad' | 'idle'

export const hostOf = (url: string) => new URL(url).host

/** The name the home page gives a featured report's site. This site's own /demo-shop is "our demo shop". */
export const siteName = (url: string, here: string) => {
  const site = new URL(url)
  return site.host === here && /^\/demo-shop\/?$/.test(site.pathname) ? 'our demo shop' : site.host
}

export const resultFor = (run: RunView, platform: Platform, line: number) =>
  run.results.find((result) => result.platform === platform && result.line === line)

/** A layout fault is one of the two checks finding something: sideways scroll, or small tap targets. */
export const faultCount = (measured: { sidewaysPx?: number; smallTargets?: number }) =>
  Number((measured.sidewaysPx ?? 0) > 0) + Number((measured.smallTargets ?? 0) > 0)

const faults = (count: number) => `${count} layout ${count === 1 ? 'fault' : 'faults'}`

export function tally(run: RunView, platform: Platform) {
  const mine = run.results.filter((result) => result.platform === platform)
  return {
    passed: mine.filter((result) => result.outcome === 'passed').length,
    failed: mine.filter((result) => result.outcome === 'failed').length,
    untested: mine.filter((result) => result.outcome === 'could_not_test').length,
  }
}

export function headline(run: RunView): { ring: Ring; title: string; summary: string } {
  const measured = run.layout.state === 'measured'
  const count = measured ? faultCount(run.layout) : 0
  const layout = !measured
    ? 'The layout could not be measured.'
    : count === 0
      ? 'Code measured no layout faults.'
      : `Code measured ${faults(count)}.`
  const total = run.lines.length

  if (total === 0) {
    const summary = 'You wrote no "must work" lines, so this run only measured the layout.'
    if (!measured) return { ring: 'idle', title: 'The layout could not be measured', summary }
    return count === 0
      ? { ring: 'ok', title: 'No layout faults measured', summary }
      : { ring: 'bad', title: `Code measured ${faults(count)}`, summary }
  }

  const ios = tally(run, 'ios')
  const android = tally(run, 'android')
  const phoneSummary = (platform: Platform) => {
    const mine = platform === 'ios' ? ios : android
    const name = PLATFORM_NAMES[platform]
    if (mine.passed === total) return `All ${total} pass on ${name}.`
    const parts = [`${mine.passed} of ${total} pass`]
    if (mine.failed) parts.push(`${mine.failed} fail`)
    if (mine.untested) parts.push(`${mine.untested} could not be tested`)
    return `${name}: ${parts.join(', ')}.`
  }

  if (ios.failed && android.failed) {
    return { ring: 'bad', title: 'Fails on both phones', summary: `${phoneSummary('ios')} ${phoneSummary('android')} ${layout}` }
  }
  if (ios.failed || android.failed) {
    const [bad, other] = ios.failed ? (['ios', 'android'] as const) : (['android', 'ios'] as const)
    const failed = bad === 'ios' ? ios.failed : android.failed
    return {
      ring: 'bad',
      title: `${failed} of ${total} ${failed === 1 ? 'fails' : 'fail'} on ${PLATFORM_NAMES[bad]}`,
      summary: `${phoneSummary(other)} ${layout}`,
    }
  }
  if (ios.passed === total && android.passed === total) {
    return { ring: 'ok', title: `All ${total} pass on both phones`, summary: layout }
  }
  const title = ios.passed + android.passed === 0 ? 'The lines could not be tested' : 'Some lines could not be tested'
  return { ring: 'idle', title, summary: `${phoneSummary('ios')} ${phoneSummary('android')} ${layout}` }
}

export function duration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000))
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${seconds % 60} s`
}

export function clock(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export const day = (time: number) =>
  new Date(time).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/** The picture that explains a phone's result: its first failed line, else its last line, else its newest. */
export function reportShot(run: RunView, platform: Platform): { url: string | null; kind: 'failed' | 'last' } {
  const mine = run.results.filter((result) => result.platform === platform).sort((a, b) => a.line - b.line)
  const failed = mine.find((result) => result.outcome === 'failed' && result.shotUrl)
  if (failed) return { url: failed.shotUrl, kind: 'failed' }
  const last = mine.findLast((result) => result.shotUrl)
  return { url: last?.shotUrl ?? run.phones[platform].shotUrl, kind: 'last' }
}
