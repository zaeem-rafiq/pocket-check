// What the pages need from the server. The app uses Convex; the browser tests use a stand-in.
import type { FunctionReturnType } from 'convex/server'
import { createContext, useContext } from 'react'
import type { api } from '../../convex/_generated/api'

export type RunView = NonNullable<FunctionReturnType<typeof api.runs.get>>
export type BoardRow = FunctionReturnType<typeof api.board.list>[number]
export type StartResult = FunctionReturnType<typeof api.runs.start>
export type SuggestionView = NonNullable<FunctionReturnType<typeof api.suggestions.get>>
export type SuggestResult = FunctionReturnType<typeof api.suggestions.request>
export type Platform = 'ios' | 'android'

/** undefined while loading, null when there is no such thing. A hook throws when the server refuses. */
export interface Backend {
  useRun(id: string | null): RunView | null | undefined
  useFeatured(): RunView | null | undefined
  useBoard(): BoardRow[] | undefined
  useSuggestion(id: string | null): SuggestionView | null | undefined
  /** True when the server has not been reachable for a while. */
  useOffline(): boolean
  suggest(args: { url: string }): Promise<SuggestResult>
  start(args: { url: string; lines: string[]; visitorId: string }): Promise<{ ok: boolean; reason?: string; runId: string | null }>
}

export const BackendContext = createContext<Backend | null>(null)

export function useBackend(): Backend {
  const backend = useContext(BackendContext)
  if (!backend) throw new Error('No backend')
  return backend
}
