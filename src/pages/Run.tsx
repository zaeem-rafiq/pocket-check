import { useEffect, useState, type ReactNode } from 'react'
import { DidNotLoad, Message, Safe } from '../components/Frame.tsx'
import { Phones, type PhoneShow } from '../components/Phones.tsx'
import { Layout, Steps } from '../components/Results.tsx'
import { useBackend, type Platform, type RunView } from '../data/backend.ts'
import { navigate } from '../router.ts'
import { clock, day, duration, headline, hostOf, PLATFORM_NAMES, PLATFORMS, reportShot, resultFor, tally } from '../view.ts'

const PHASES = { opening: 'opening', trying: 'trying', checking: 'checking' } as const

function liveShow(run: RunView, platform: Platform): PhoneShow {
  const phone = run.phones[platform]
  const name = `cloud ${PLATFORM_NAMES[platform]}`
  if (phone.state === 'did_not_start') return { screen: 'fail', note: 'Did not start' }
  if (run.status !== 'running') return { screen: 'blank', note: 'Waiting' }
  const step = phone.step
  const result = step ? resultFor(run, platform, step.line) : undefined
  let badge: PhoneShow['badge'] = null
  if (step) {
    const number = `Step ${step.line + 1}`
    if (result?.outcome === 'failed') badge = { kind: 'bad', text: `${number} · fail` }
    else if (result?.outcome === 'passed') badge = { kind: 'ok', text: `${number} · pass` }
    else if (result) badge = { kind: 'run', text: `${number} · untested` }
    else badge = { kind: 'run', text: `${number} · ${PHASES[step.phase]}` }
  }
  if (!phone.shotUrl) {
    return { screen: 'boot', note: phone.state === 'running' ? 'Opening your link' : 'Starting', badge }
  }
  return { screen: 'shot', shot: phone.shotUrl, alt: `Newest screenshot of ${hostOf(run.url)} on the ${name}`, badge }
}

function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  return now
}

function Progress({ run }: { run: RunView }) {
  const segments = run.lines.map((_, line) => {
    const done = PLATFORMS.every((p) => resultFor(run, p, line))
    if (done) return 'd'
    return PLATFORMS.some((p) => run.phones[p].step?.line === line) ? 'a' : ''
  })
  return (
    <div
      className="prog"
      role="img"
      aria-label={`${segments.filter((s) => s === 'd').length} of ${segments.length} lines finished`}
    >
      {segments.map((state, i) => (
        <i key={i} className={state} />
      ))}
    </div>
  )
}

function LiveHeader({ run, label }: { run: RunView; label: string }) {
  const now = useNow()
  return (
    <div className="rh">
      <h1 className="site">{hostOf(run.url)}</h1>
      <span className="pill" role="status">
        <span className="dot warn" aria-hidden="true" />
        {label}
      </span>
      {run.startedAt !== null && <span className="time">{clock(now - run.startedAt)}</span>}
      <Progress run={run} />
    </div>
  )
}

function Live({ run }: { run: RunView }) {
  const starting = PLATFORMS.every((p) => run.phones[p].state === 'starting')
  const label =
    run.status === 'checking' ? 'Checking link' : run.status === 'queued' ? 'In line' : starting ? 'Starting phones' : 'Running'
  const lost = PLATFORMS.filter((p) => run.phones[p].state === 'did_not_start')
  const caption =
    run.status !== 'running'
      ? 'The phones start when your run does'
      : starting
        ? 'A new screenshot appears when each phone is ready'
        : 'Each phone shows its newest screenshot'
  return (
    <>
      <LiveHeader run={run} label={label} />
      <div className="grid2">
        <div>
          <Phones show={{ ios: liveShow(run, 'ios'), android: liveShow(run, 'android') }} caption={caption} />
        </div>
        <div>
          {run.status === 'queued' && (
            <Message kind="info" role="status">
              <b>Both phones are busy.</b> You are number {run.position} in line. This page starts your run by itself.
            </Message>
          )}
          {lost.map((platform) => {
            const other = platform === 'ios' ? 'android' : 'ios'
            return (
              <Message kind="bad" role="alert" key={platform}>
                <b>The {platform === 'ios' ? 'iPhone' : 'Android phone'} did not start.</b>
                {!lost.includes(other) && ` The ${PLATFORM_NAMES[other]} run continues.`}
              </Message>
            )
          })}
          {run.lines.length === 0 ? (
            <Message kind="info">You wrote no &quot;must work&quot; lines, so this run only measures the layout.</Message>
          ) : (
            <Steps run={run} />
          )}
          <Layout run={run} />
        </div>
      </div>
    </>
  )
}

function Verdict({ ring, title, children }: { ring: 'ok' | 'bad' | 'idle'; title: string; children?: ReactNode }) {
  const mark = ring === 'ok' ? '✓' : ring === 'bad' ? '✕' : '?'
  return (
    <div className="ver">
      <div className={`ring ${ring}`} aria-hidden="true">
        {mark}
      </div>
      <div>
        <h1 className="vt">{title}</h1>
        {children}
      </div>
    </div>
  )
}

const again = (run: RunView) => () => navigate('/', { url: run.url, lines: run.lines })

function Share() {
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const link = window.location.href
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied('yes')
    } catch {
      setCopied('failed')
    }
  }
  return (
    <>
      <div className="share">
        <input className="lk" readOnly value={link} aria-label="Link to this report" onFocus={(e) => e.target.select()} />
        <button type="button" className="btn" onClick={copy}>
          {copied === 'yes' ? 'Copied' : 'Copy link'}
        </button>
      </div>
      <p className="copynote" role="status">
        {copied === 'failed' ? 'Copying is blocked here. Select the link and copy it.' : ''}
      </p>
    </>
  )
}

function Report({ run }: { run: RunView }) {
  const { ring, title, summary } = headline(run)
  const host = hostOf(run.url)
  const shots = { ios: reportShot(run, 'ios'), android: reportShot(run, 'android') }
  const show = (platform: Platform): PhoneShow => {
    if (run.phones[platform].state === 'did_not_start') return { screen: 'fail', note: 'Did not start' }
    const { url } = shots[platform]
    const { passed, failed, untested } = tally(run, platform)
    const badge: PhoneShow['badge'] = run.lines.length
      ? untested && !failed
        ? { kind: 'run', text: `${untested} untested` }
        : { kind: failed ? 'bad' : 'ok', text: `${passed} of ${run.lines.length} pass` }
      : null
    return {
      screen: url ? 'shot' : 'blank',
      note: 'No screenshot',
      shot: url,
      alt: `Screenshot of ${host} on the cloud ${PLATFORM_NAMES[platform]}`,
      badge,
    }
  }
  const caption = run.lines.length
    ? PLATFORMS.map((p) => `${PLATFORM_NAMES[p]}: ${shots[p].kind === 'failed' ? 'the step that failed' : 'last step'}`).join(' · ')
    : 'Each phone after opening your link'
  return (
    <>
      <Verdict ring={ring} title={title}>
        <p className="vs">{summary}</p>
        {run.message && <p className="vs">{run.message}</p>}
        <div className="meta">
          <span className="site">{host}</span>
          {run.startedAt !== null && run.finishedAt !== null && (
            <span className="chip">{duration(run.finishedAt - run.startedAt)}</span>
          )}
          <span className="chip">{day(run.createdAt)}</span>
        </div>
      </Verdict>
      <div className="grid2">
        <div>
          <Phones show={{ ios: show('ios'), android: show('android') }} caption={caption} />
          <Share />
          <button type="button" className="btn ghost wide" onClick={again(run)}>
            Test again
          </button>
        </div>
        <div>
          {run.lines.length > 0 && <Steps run={run} />}
          <Layout run={run} />
        </div>
      </div>
    </>
  )
}

function Loading() {
  return (
    <div aria-busy="true">
      <h1 className="sr">Loading the report</h1>
      <div className="ver">
        <div className="ring idle" />
        <div className="grow">
          <div className="sk big" />
          <div className="sk half" />
        </div>
      </div>
      <div className="grid2">
        <div>
          <Phones show={{ ios: { screen: 'blank' }, android: { screen: 'blank' } }} caption="Loading the report" />
        </div>
        <div className="log pad">
          <div className="sk" />
          <div className="sk" />
          <div className="sk most" />
        </div>
      </div>
    </div>
  )
}

function Content({ id }: { id: string }) {
  const backend = useBackend()
  const run = backend.useRun(id)
  const offline = backend.useOffline()
  if (run === undefined) {
    return offline ? (
      <>
        <h1 className="sr">Report</h1>
        <DidNotLoad what="report" />
      </>
    ) : (
      <Loading />
    )
  }
  if (run === null) {
    return (
      <>
        <Verdict ring="idle" title="This report does not exist">
          <p className="vs">The link may be mistyped, or the report was removed.</p>
        </Verdict>
        <button type="button" className="btn narrow" onClick={() => navigate('/')}>
          Test your own app <i aria-hidden="true">→</i>
        </button>
      </>
    )
  }
  if (run.status === 'did_not_finish' || run.status === 'refused') {
    const title = run.status === 'refused' ? 'This run did not start' : 'This run did not finish'
    return (
      <>
        <div className="ver">
          <div className="ring bad" aria-hidden="true">
            !
          </div>
          <div>
            <h1 className="vt">{title}</h1>
            <p className="vs">{run.message}</p>
            <div className="meta">
              <span className="site">{hostOf(run.url)}</span>
            </div>
          </div>
        </div>
        <button type="button" className="btn narrow" onClick={again(run)}>
          Test again <i aria-hidden="true">→</i>
        </button>
      </>
    )
  }
  return run.status === 'done' ? <Report run={run} /> : <Live run={run} />
}

export function Run({ id }: { id: string }) {
  return (
    <main className="wrap">
      <Safe
        key={id}
        fallback={
          <>
            <h1 className="sr">Report</h1>
            <DidNotLoad what="report" />
          </>
        }
      >
        <Content id={id} />
      </Safe>
    </main>
  )
}
