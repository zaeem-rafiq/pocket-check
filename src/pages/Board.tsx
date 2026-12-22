import { useState } from 'react'
import { DidNotLoad, Message, Safe } from '../components/Frame.tsx'
import { useBackend, type BoardRow } from '../data/backend.ts'
import { navigate } from '../router.ts'
import { day, hostOf } from '../view.ts'
import { Matrix } from './Home.tsx'

type Filter = 'all' | 'faults' | 'clean'

function Entries({ rows }: { rows: BoardRow[] }) {
  const [filter, setFilter] = useState<Filter>('all')
  const faulty = rows.filter((row) => row.smallTargets > 0)
  const shown = filter === 'all' ? rows : rows.filter((row) => row.smallTargets > 0 === (filter === 'faults'))
  const filters: [Filter, string][] = [
    ['all', `All ${rows.length}`],
    ['faults', `Small targets ${faulty.length}`],
    ['clean', `None ${rows.length - faulty.length}`],
  ]
  return (
    <>
      <span className="tick r" aria-hidden="true">
        [ {rows.length} {rows.length === 1 ? 'ENTRY' : 'ENTRIES'} ]
      </span>
      <p className="sub">
        Build Break entries, measured by code in Chrome at phone width (390 px). A tap target is a link, button or field. Under 44 px wide or high, it is hard to hit with a thumb. Links inside text count. Each number was measured twice, on two machines.
      </p>
      <div className="strip">
        <div className="num">
          {faulty.length}
          <small> / {rows.length}</small>
        </div>
        <p>
          measured Build Break apps have a tap target under 44 px
          <br />
          Is one of these yours? Fix it, then test again.
        </p>
        <Matrix rows={rows} />
      </div>
      <div className="filters" role="group" aria-label="Show entries">
        {filters.map(([value, label]) => (
          <button
            type="button"
            key={value}
            className={`f ${filter === value ? 'on' : ''}`}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
        <span className="chip">Chrome 390 px · no phone runs</span>
      </div>
      <ul className="log">
        {shown.map((row) => {
          const count = row.smallTargets
          return (
            <li className="br" key={row.url}>
              <span className={`st ${count ? 'bad' : 'ok'}`}>
                {count ? `${count} small` : '✓ None'}
              </span>
              <a className="nm" href={row.url} target="_blank" rel="noreferrer">
                {row.name}
                <small>
                  {hostOf(row.url)} · {day(row.measuredAt)}
                </small>
              </a>
              <span className="x x1">sideways {row.sidewaysPx} px</span>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Content() {
  const backend = useBackend()
  const rows = backend.useBoard()
  const offline = backend.useOffline()
  if (rows === undefined) {
    if (offline) return <DidNotLoad what="board" />
    return (
      <div aria-busy="true">
        <p className="sr">Loading the board</p>
        <div className="sk half big" />
        <div className="log">
          {[0, 1, 2, 3, 4].map((i) => (
            <div className="br" key={i}>
              <div className="sk" />
              <div className="sk most" />
              <div className="sk x1 short" />
            </div>
          ))}
        </div>
      </div>
    )
  }
  if (rows.length === 0) {
    return (
      <>
        <Message kind="info">The test of the Build Break entries has not run yet. Check back soon, or test your own app now.</Message>
        <button type="button" className="btn narrow" onClick={() => navigate('/')}>
          Test your own app <i aria-hidden="true">→</i>
        </button>
      </>
    )
  }
  return <Entries rows={rows} />
}

export function Board() {
  return (
    <main className="wrap">
      <span className="tick l" aria-hidden="true">
        [ CHROME 390 PX ]
      </span>
      <h1 className="hero">
        Build Break <em>on a phone</em>
      </h1>
      <Safe fallback={<DidNotLoad what="board" />}>
        <Content />
      </Safe>
    </main>
  )
}
