// The app and its one component: static hosting, which serves the built screens from
// https://<deployment>.convex.site. The app has no HTTP routes of its own.
import staticHosting from '@convex-dev/static-hosting/convex.config'
import { defineApp } from 'convex/server'

const app = defineApp({ httpPrefix: '/api' })
app.use(staticHosting, { httpPrefix: '/' })

export default app
