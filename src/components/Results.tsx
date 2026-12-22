import { Fragment, type ReactNode } from 'react'
import { MIN_TARGET_PX, VIEWPORT_WIDTH } from '../../convex/lib/layout.ts'
import type { Platform, RunView } from '../data/backend.ts'
import { PLATFORMS, PLATFORM_NAMES, resultFor } from '../view.ts'

function Status({ run, platform, line }: { run: RunView; platform: Platform; line: number }) {
  const result = resultFor(run, platform, line)
  const phone = run.phones[platform]
  if (result?.outcome === 'passed') return <span className="st ok">✓ Pass</span>
  if (result?.outcome === 'failed') return <span className="st bad">✕ Fail</span>
  if (phone.state === 'did_not_start') {
    return (
      <span className="st wait" title="Could not test">
        – No run
      </span>
    )
  }
  if (result) return <span className="st run">? Untested</span>
  if (run.status === 'running' && phone.step?.line === line) return <span className="st run">● Testing</span>
  return <span className="st wait">○ Queue</span>
}

export function Steps({ run }: { run: RunView }) {
  return (
    <section className="log" aria-label="Must work">
      <div className="lh">
        <h2>Must work</h2>
        <small>Judged by Revyl&apos;s agent</small>
      </div>
      <table>
        <thead>
          <tr className="cols">
            <th scope="col">Your line</th>
            <th scope="col">iPhone</th>
            <th scope="col">Android</th>
          </tr>
        </thead>
        <tbody>
          {run.lines.map((text, line) => (
            <Fragment key={line}>
              <tr className="lr">
                <th scope="row" className="q">
                  <b aria-hidden="true">{String(line + 1).padStart(2, '0')}</b>
                  <span>{text}</span>
                </th>
                {PLATFORMS.map((platform) => (
                  <td key={platform}>
                    <Status run={run} platform={platform} line={line} />
                  </td>
                ))}
              </tr>
              {PLATFORMS.map((platform) => {
                const result = resultFor(run, platform, line)
                if (!result || result.outcome === 'passed') return null
                if (result.outcome === 'could_not_test' && run.phones[platform].state === 'did_not_start') return null
                const failed = result.outcome === 'failed'
                return (
                  <tr className="whyrow" key={platform}>
                    <td colSpan={3}>
                      <div className={failed ? 'why' : 'why untested'}>
                        <b>
                          {failed ? 'AGENT' : 'COULD NOT TEST'} · {PLATFORM_NAMES[platform].toUpperCase()}
                        </b>{' '}
                        {result.reason}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </section>
  )
}

function Measure({ label, value, bad, bar }: { label: string; value: ReactNode; bad?: boolean; bar?: number }) {
  return (
    <div className="mr">
      <dt>{label}</dt>
      <dd className={`val ${bad === undefined ? 'wait' : bad ? 'bad' : 'ok'}`}>{value}</dd>
      {bar !== undefined && bar > 0 && (
        <dd className="bar" aria-hidden="true">
          <i style={{ width: `${Math.min(100, bar)}%` }} />
        </dd>
      )}
    </div>
  )
}

export function Layout({ run }: { run: RunView }) {
  const { state, sidewaysPx = 0, smallTargets = 0, reason } = run.layout
  const measured = state === 'measured'
  const waiting = state === 'pending' ? 'measuring…' : 'could not test'
  return (
    <section className="log layout" aria-label="Layout">
      <div className="lh">
        <h2>Layout</h2>
        <small>Measured by code · Chrome {VIEWPORT_WIDTH} px</small>
      </div>
      <dl>
        <Measure
          label="Page scrolls sideways"
          value={measured ? `${sidewaysPx} px` : waiting}
          bad={measured ? sidewaysPx > 0 : undefined}
          bar={measured ? (sidewaysPx / VIEWPORT_WIDTH) * 100 : undefined}
        />
        <Measure
          label={`Tap targets under ${MIN_TARGET_PX} px`}
          value={measured ? smallTargets : waiting}
          bad={measured ? smallTargets > 0 : undefined}
        />
      </dl>
      {state === 'could_not_test' && reason && <p className="layoutwhy">{reason}</p>}
    </section>
  )
}
