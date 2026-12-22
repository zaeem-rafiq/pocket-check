import { ConvexProvider } from 'convex/react'
import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { BackendContext } from './data/backend.ts'
import { createConvexBackend } from './data/convexBackend.ts'

async function providers(app: ReactNode): Promise<ReactNode> {
  // The stand-in server exists only in the browser tests' build mode, and is left out of every other build.
  if (import.meta.env.MODE === 'e2e') {
    const { fakeBackend } = await import('./testing/fakeBackend.ts')
    return <BackendContext value={fakeBackend}>{app}</BackendContext>
  }
  const address: unknown = import.meta.env.VITE_CONVEX_URL
  if (typeof address !== 'string' || address === '') return <p>This app has no server address, so it cannot run.</p>
  const { backend, client } = createConvexBackend(address)
  return (
    <ConvexProvider client={client}>
      <BackendContext value={backend}>{app}</BackendContext>
    </ConvexProvider>
  )
}

const root = createRoot(document.getElementById('root')!)
void providers(<App />).then((tree) => root.render(<StrictMode>{tree}</StrictMode>))
