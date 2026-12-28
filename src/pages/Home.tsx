import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { MAX_LINE_LENGTH } from '../../convex/lib/config.ts'
import { checkPublicUrl } from '../../convex/lib/publicUrl.ts'
import { Message, Safe } from '../components/Frame.tsx'
import { Phones, type PhoneShow } from '../components/Phones.tsx'
import { useBackend, type Platform, type RunView } from '../data/backend.ts'
import { follow, navigate, readDraft } from '../router.ts'
import { faultCount, hostOf, reportShot, siteName, tally } from '../view.ts'

// Shown as grey hints only. A visitor's own app may have none of these, so they are never sent.
const EXAMPLE_LINES = [
  'The sign-up button is visible without scrolling',
  'The pricing page opens from the menu',
  'Adding an item shows it in the list',
]

function visitorId(): string {
  const known = window.localStorage.getItem('pc-visitor')
  if (known) return known
  const made = crypto.randomUUID()
  window.localStorage.setItem('pc-visitor', made)
  return made
}

/** A text box that is as tall as its text, so a long line is never cut off. */
function GrowingText(props: { value: string; label: string; hint: string; readOnly: boolean; onChange: (text: string) => void }) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useLayoutEffect(() => {
    const fit = () => {
      const box = ref.current
      if (!box) return
      box.style.height = 'auto'
      box.style.height = `${box.scrollHeight}px`
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [props.value])
  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={props.label}
      maxLength={MAX_LINE_LENGTH}
      readOnly={props.readOnly}
      placeholder={`For example: ${props.hint}`}
      value={props.value}
      onChange={(event) => props.onChange(event.target.value.replace(/\n/g, ' '))}
    />
  )
}

function linkAdvice(url: string): { title: string; more: string } | null {
  const checked = checkPublicUrl(url)
  if (checked.ok) return null
  const suggestion = `https://${url.trim()}`
  const missing = !url.includes('://') && checkPublicUrl(suggestion).ok
  return { title: checked.reason, more: missing ? `Did you mean ${suggestion}?` : '' }
}

/** Splits a message into its first sentence, shown bold, and the rest. */
function split(message: string): { title: string; more: string } {
  const end = message.indexOf('. ')
  return end === -1 ? { title: message, more: '' } : { title: message.slice(0, end + 1), more: message.slice(end + 2) }
}

/** How the last "Suggest three lines" ended, while there is something to say about it. */
type SuggestNote = 'suggested' | 'unread' | 'nothing' | 'limit'

function SuggestMessage({ note }: { note: Exclude<SuggestNote, 'suggested'> }) {
  if (note === 'unread') {
    return (
      <Message kind="bad">
        <b>We could not read that page.</b>
        <br />
        Write your own lines, or try again in a minute.
      </Message>
    )
  }
  return note === 'nothing' ? (
    <Message kind="info">
      <b>We found nothing to suggest on that page.</b> Write your own lines, or leave them empty to check the layout only.
    </Message>
  ) : (
    <Message kind="info">
      <b>No more suggestions today.</b> Write your own lines.
    </Message>
  )
}

function Composer() {
  const backend = useBackend()
  const draft = readDraft()
  const [url, setUrl] = useState(draft?.url ?? '')
  const [lines, setLines] = useState(() => [0, 1, 2].map((i) => (draft?.lines[i] ?? '')))
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<{ title: string; more: string } | null>(null)
  const [runId, setRunId] = useState<string | null>(null)
  const [other, setOther] = useState<string | null>(null)
  const run = backend.useRun(runId)

  const [asking, setAsking] = useState(false)
  const [pending, setPending] = useState<string | null>(null)
  const [note, setNote] = useState<SuggestNote | null>(null)
  const [suggested, setSuggested] = useState(false)
  /** The lines typed in since the button was pressed, which a late suggestion must not overwrite. */
  const [typed, setTyped] = useState<number[]>([])
  /** Counts presses and changes of the link, so that an answer for an older one is dropped. */
  const latest = useRef(0)
  const suggestion = backend.useSuggestion(pending)
  const reading = asking || pending !== null

  // Taken once, during the render that brings the answer.
  if (pending !== null && suggestion !== undefined && suggestion?.status !== 'reading') {
    setPending(null)
    if (suggestion?.status === 'done') {
      setLines(lines.map((line, i) => (typed.includes(i) ? line : (suggestion.lines[i] ?? ''))))
      setSuggested(true)
      setNote('suggested')
    } else setNote(suggestion?.status === 'nothing' ? 'nothing' : 'unread')
  }

  const status = run?.status
  useEffect(() => {
    if (runId && (status === 'running' || status === 'done' || status === 'did_not_finish')) navigate(`/r/${runId}`)
  }, [runId, status])

  const refused = run?.status === 'refused' ? split(run.message ?? 'The link could not be checked.') : null
  const error = problem ?? refused
  const waiting = sending || (runId !== null && !refused)
  const queued = run?.status === 'queued'
  const empty = url.trim() === ''

  const edit = () => {
    setProblem(null)
    setOther(null)
    setNote(null)
    if (refused) setRunId(null)
  }

  const stopReading = () => {
    latest.current += 1
    setAsking(false)
    setPending(null)
  }

  const suggest = async () => {
    if (empty || waiting || reading) return
    edit()
    const advice = linkAdvice(url)
    if (advice) return setProblem(advice)
    const mine = ++latest.current
    setTyped([])
    setSuggested(false)
    setAsking(true)
    try {
      const result = await backend.suggest({ url: url.trim() })
      if (latest.current !== mine) return
      if (result.ok) setPending(result.id)
      else if (result.kind === 'limit') setNote('limit')
      else setProblem(split(result.reason))
    } catch {
      if (latest.current === mine) setNote('unread')
    } finally {
      if (latest.current === mine) setAsking(false)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (empty || waiting) return
    stopReading()
    edit()
    setRunId(null)
    const advice = linkAdvice(url)
    if (advice) return setProblem(advice)
    setSending(true)
    try {
      const result = await backend.start({ url: url.trim(), lines, visitorId: visitorId() })
      if (result.ok) setRunId(result.runId)
      else if (result.runId) setOther(result.runId)
      else setProblem(split(result.reason ?? 'The run was not accepted.'))
    } catch {
      setProblem({ title: 'The run was not sent.', more: 'Your connection may have dropped. Try again.' })
    } finally {
      setSending(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className={`comp ${error ? 'err' : ''}`}>
        <div className="url">
          <span className="g" aria-hidden="true" />
          <input
            type="url"
            inputMode="url"
            aria-label="Link to your app"
            aria-invalid={error ? true : undefined}
            aria-describedby="composer-message"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder="https://your-app.example"
            readOnly={waiting}
            value={url}
            onChange={(event) => {
              setUrl(event.target.value)
              stopReading()
              setSuggested(false)
              edit()
            }}
          />
        </div>
        <div className="sg">
          <button
            type="button"
            className={`sgb ${empty || waiting ? 'off' : ''}`}
            disabled={empty || waiting}
            // Not `disabled`, which would drop the keyboard focus while the page is read.
            aria-disabled={reading || undefined}
            onClick={suggest}
          >
            {reading ? (
              <>
                <span className="sp" aria-hidden="true" /> Reading your page
              </>
            ) : (
              <span>
                <span aria-hidden="true">{suggested ? '↻' : '✦'}</span>
                {suggested ? ' Suggest again' : ' Suggest three lines from this page'}
              </span>
            )}
          </button>
          <span className="sgn">
            {reading ? 'About 10 seconds' : empty ? 'Paste a link first' : note === 'suggested' ? 'Suggested from your page. Edit any line.' : ''}
          </span>
        </div>
        {lines.map((text, i) => (
          <div className="ln" key={i}>
            <b aria-hidden="true">{`0${i + 1}`}</b>
            <GrowingText
              value={text}
              label={`Must work, line ${i + 1}`}
              hint={EXAMPLE_LINES[i] ?? ''}
              readOnly={waiting}
              onChange={(next) => {
                setLines(lines.map((line, j) => (j === i ? next : line)))
                setTyped((already) => [...already, i])
                edit()
              }}
            />
          </div>
        ))}
        <div className="cfoot">
          <div className="chips">
            <span className="chip">iPhone</span>
            <span className="chip">Android</span>
            <span className="chip">Chrome 390 px</span>
          </div>
          <button type="submit" className={`btn ${empty || waiting ? 'off' : ''}`} disabled={empty || waiting}>
            {queued ? 'Starting two phones' : waiting ? 'Checking your link' : 'Test on phones'} <i aria-hidden="true">→</i>
          </button>
        </div>
      </div>
      <div id="composer-message" aria-live="polite">
        {error ? (
          <Message kind="bad">
            <b>{error.title}</b>
            {error.more && (
              <>
                <br />
                {error.more}
              </>
            )}
          </Message>
        ) : queued ? (
          <Message kind="info">
            <b>Both phones are busy.</b> You are number {run.position} in line. This page starts your run by itself.
          </Message>
        ) : other ? (
          <Message kind="info">
            <b>You already have a run in progress.</b>{' '}
            <a className="tl" href={`/r/${other}`} onClick={follow}>
              Open your run
            </a>
          </Message>
        ) : reading ? (
          <span className="sr">Reading your page.</span>
        ) : note === 'suggested' ? (
          <span className="sr">Suggested from your page. Edit any line.</span>
        ) : note ? (
          <SuggestMessage note={note} />
        ) : empty ? (
          <Message kind="info">Paste a link to start. Write up to three things that must work, or leave them empty to check the layout only.</Message>
        ) : null}
      </div>
    </form>
  )
}

/** A drawing of what a run looks like. It is not a result, and its caption says so. */
function Illustration() {
  const drawn = (list: boolean) => (
    <div className="drawn" aria-hidden="true">
      <div className="sb" />
      <div className="ui">
        <h6>{list ? 'Your items' : 'Your app'}</h6>
        {list ? (
          <>
            <div className="rw"><i /></div>
            <div className="rw"><i /></div>
            <div className="rw new"><i /><b>✓</b></div>
            <div className="cta" />
          </>
        ) : (
          <>
            <div className="hb" />
            <div className="t" />
            <div className="t" />
            <div className="cta" />
            <div className="li" />
            <div className="li" />
          </>
        )}
      </div>
    </div>
  )
  return (
    <div className="stage sm" role="img" aria-label="Example illustration of a cloud iPhone and a cloud Android testing an app">
      <div className="phones">
        {(['ios', 'android'] as const).map((platform) => (
          <div className="phone" key={platform}>
            <div className={`dev ${platform === 'android' ? 'and' : ''}`}>
              <div className="isl" />
              <div className="scr">{drawn(platform === 'ios')}</div>
              <div className={`bdg ${platform === 'ios' ? 'ok' : 'bad'}`}>{platform === 'ios' ? '✓ Pass' : '✕ Fail'}</div>
            </div>
            <div className="pname">Cloud {platform === 'ios' ? 'iPhone' : 'Android'}</div>
            <div className="pmeta">{platform === 'ios' ? 'iOS simulator' : 'Android emulator'}</div>
          </div>
        ))}
      </div>
      <div className="snap">Example illustration, not a real result</div>
    </div>
  )
}

function Featured({ run }: { run: RunView }) {
  const host = hostOf(run.url)
  const show = (platform: Platform): PhoneShow => {
    const shot = reportShot(run, platform).url
    const { passed, failed } = tally(run, platform)
    return {
      screen: shot ? 'shot' : 'blank',
      shot,
      alt: `Screenshot of ${host} on the cloud ${platform === 'ios' ? 'iPhone' : 'Android'}`,
      badge: run.lines.length ? { kind: failed ? 'bad' : 'ok', text: `${passed} of ${run.lines.length} pass` } : null,
    }
  }
  const measured = run.layout.state === 'measured' ? ` · ${faultCount(run.layout)} layout faults` : ''
  return (
    <>
      <Phones small show={{ ios: show('ios'), android: show('android') }} caption={`A real report: ${siteName(run.url, window.location.host)}${measured}`} />
      <a className="tl" href={`/r/${run.id}`} onClick={follow}>
        Open this report
      </a>
    </>
  )
}

function Sample() {
  const run = useBackend().useFeatured()
  return run ? <Featured run={run} /> : <Illustration />
}

/** Shown only when real, published board measurements exist. */
function Strip() {
  const rows = useBackend().useBoard()
  if (!rows?.length) return null
  const small = rows.filter((row) => row.smallTargets > 0).length
  return (
    <div className="strip">
      <div className="num">
        {small}
        <small> / {rows.length}</small>
      </div>
      <p>
        measured Build Break apps have a tap target under 44 px
        <br />
        <a className="tl" href="/board" onClick={follow}>
          See the board →
        </a>
      </p>
      <Matrix rows={rows} />
    </div>
  )
}

export function Matrix({ rows }: { rows: { smallTargets: number; url: string }[] }) {
  return (
    <div className="mx" aria-hidden="true">
      {rows.map((row) => (
        <i key={row.url} className={row.smallTargets > 0 ? 'hit' : ''} />
      ))}
    </div>
  )
}

export function Home() {
  return (
    <main className="wrap">
      <span className="tick l" aria-hidden="true">
        [ 390 × 844 ]
      </span>
      <span className="tick r" aria-hidden="true">
        [ 2 PHONES ]
      </span>
      <div className="home">
        <div>
          <span className="pill intro">
            <span className="dot" aria-hidden="true" />
            No login · two cloud phones
          </span>
          <h1 className="hero">
            Does your app work <em>on a phone?</em>
          </h1>
          <p className="sub">
            It works on your laptop. Paste your link and watch a cloud iPhone and Android phone test the three things that matter.
          </p>
          <Composer />
        </div>
        <div className="hs">
          <Safe fallback={<Illustration />}>
            <Sample />
          </Safe>
        </div>
      </div>
      <Safe fallback={null}>
        <Strip />
      </Safe>
    </main>
  )
}
