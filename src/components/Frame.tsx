import { Component, type ReactNode } from 'react'
import { follow } from '../router.ts'

export function Nav() {
  return (
    <header className="nav">
      <a className="logo" href="/" onClick={follow}>
        <span className="mark" aria-hidden="true" />
        Pocket Check
      </a>
      <nav className="navr" aria-label="Main">
        <a href="/board" onClick={follow}>
          Board
        </a>
        <span className="pill l2">
          <span className="dot" aria-hidden="true" />
          Build Break · Week 2
        </span>
      </nav>
    </header>
  )
}

/** Shows the fallback when something below it throws, such as a query the server refused. */
export class Safe extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

export function Message({ kind, children, role }: { kind: 'bad' | 'info'; children: ReactNode; role?: 'alert' | 'status' }) {
  return (
    <div className={`msg ${kind}`} role={role}>
      <span>{children}</span>
    </div>
  )
}

export function DidNotLoad({ what }: { what: string }) {
  return (
    <Message kind="bad" role="alert">
      <b>The {what} did not load.</b> Your connection may have dropped.{' '}
      <button type="button" className="textbtn" onClick={() => window.location.reload()}>
        Reload
      </button>
    </Message>
  )
}
