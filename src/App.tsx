import { Nav } from './components/Frame.tsx'
import { Board } from './pages/Board.tsx'
import { DemoShop } from './pages/DemoShop.tsx'
import { Home } from './pages/Home.tsx'
import { Run } from './pages/Run.tsx'
import { usePath } from './router.ts'

function App() {
  const path = usePath()
  // Someone else's pretend shop, for Pocket Check to test: none of this app's frame, and no link to it.
  if (/^\/demo-shop\/?$/.test(path)) return <DemoShop />
  const report = /^\/r\/([^/]+)\/?$/.exec(path)
  return (
    <div className="app">
      <Nav />
      {report ? <Run key={report[1]} id={report[1]!} /> : /^\/board\/?$/.test(path) ? <Board /> : <Home />}
    </div>
  )
}

export default App
