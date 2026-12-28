import { ConvexReactClient, useConvexConnectionState, useQuery } from 'convex/react'
import { useEffect, useState } from 'react'
import { api } from '../../convex/_generated/api'
import type { Backend } from './backend.ts'

const OFFLINE_AFTER_MS = 8_000

export function createConvexBackend(address: string): { backend: Backend; client: ConvexReactClient } {
  const client = new ConvexReactClient(address)
  const backend: Backend = {
    useRun: (id) => useQuery(api.runs.get, id === null ? 'skip' : { id }),
    useFeatured: () => useQuery(api.runs.featured),
    useBoard: () => useQuery(api.board.list),
    useSuggestion: (id) => useQuery(api.suggestions.get, id === null ? 'skip' : { id }),
    useOffline: () => {
      const connected = useConvexConnectionState().isWebSocketConnected
      const [offline, setOffline] = useState(false)
      useEffect(() => {
        const timer = setTimeout(() => setOffline(!connected), connected ? 0 : OFFLINE_AFTER_MS)
        return () => clearTimeout(timer)
      }, [connected])
      return offline
    },
    start: (args) => client.mutation(api.runs.start, args),
    suggest: (args) => client.mutation(api.suggestions.request, args),
  }
  return { backend, client }
}
