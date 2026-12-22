// Real paths: /, /r/<id>, /board, and /demo-shop (a pretend shop to test). A static host must answer
// them with index.html.
import { useSyncExternalStore, type MouseEvent } from 'react'

const CHANGE = 'pc:navigate'

export interface Draft {
  url: string
  lines: string[]
}

export function navigate(path: string, draft?: Draft) {
  window.history.pushState(draft ?? null, '', path)
  window.dispatchEvent(new Event(CHANGE))
  window.scrollTo(0, 0)
}

function subscribe(changed: () => void) {
  window.addEventListener('popstate', changed)
  window.addEventListener(CHANGE, changed)
  return () => {
    window.removeEventListener('popstate', changed)
    window.removeEventListener(CHANGE, changed)
  }
}

export const usePath = () => useSyncExternalStore(subscribe, () => window.location.pathname)

/** The link and lines a "Test again" button carried to the home page. */
export function readDraft(): Draft | null {
  const state: unknown = window.history.state
  if (typeof state !== 'object' || state === null || !('url' in state) || !('lines' in state)) return null
  const { url, lines } = state
  if (typeof url !== 'string' || !Array.isArray(lines)) return null
  return { url, lines: lines.filter((line): line is string => typeof line === 'string') }
}

/** Handles a plain click on an internal link without reloading; other clicks open as usual. */
export function follow(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  navigate(event.currentTarget.pathname)
}
