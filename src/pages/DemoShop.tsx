// "Pinecone Supply": a made-up shop that Pocket Check can test, at /demo-shop. Nothing is for sale.
// It has exactly these faults ON PURPOSE. Do not fix them; e2e/demo-shop.spec.ts asserts them.
//   DEMO FAULT 1: the menu opens, but it has no link to a pricing page.
//   DEMO FAULT 2: under 480 px wide, the offer banner is too wide, so the page scrolls sideways.
//   DEMO FAULT 3: the three icon buttons in the header are 28 px. Every other target is 44 px or more.
// The "Sign up" button near the top and adding a product to "Your list" work.
// Class names start with "ps-" so that no style of Pocket Check's own screens applies here.
import { useLayoutEffect, useState } from 'react'
import './DemoShop.css'

// DEMO FAULT 1: no pricing link in the menu.
const MENU = [
  ['#products', 'Products'],
  ['#about', 'About'],
  ['#contact', 'Contact'],
] as const

// DEMO FAULT 3: these three buttons are 28 px (.ps-icon in DemoShop.css).
const ICONS = [
  { name: 'Search', shape: 'M7 2a5 5 0 1 0 0 10A5 5 0 0 0 7 2Zm4 9 3 3' },
  { name: 'Account', shape: 'M8 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM2 14c1-5 11-5 12 0' },
  { name: 'Basket', shape: 'M2 6h12l-2 8H4ZM5 6l3-4 3 4' },
]

// DEMO FAULT 2: the offer in this banner stays 430 px wide on a phone (.ps-banner in DemoShop.css).
const OFFER = 'Autumn offer: free twine with every order this week'

const PRODUCTS = [
  { name: 'Cedar camp mug', note: 'Enamel, holds 12 oz', price: '$14' },
  { name: 'Trail notebook', note: '80 pages that shrug off rain', price: '$9' },
  { name: 'Wool work socks', note: 'Two pairs, one size', price: '$18' },
  { name: 'Pocket lantern', note: 'Charges by USB', price: '$22' },
]

function Links() {
  return MENU.map(([href, label]) => (
    <a key={href} href={href}>
      {label}
    </a>
  ))
}

export function DemoShop() {
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [added, setAdded] = useState<string[]>([])

  useLayoutEffect(() => {
    const before = document.title
    document.title = 'Pinecone Supply (demo)'
    // Fault 2 must also show on a phone. Without minimum-scale=1 a phone browser widens its window
    // to fit the banner, and then scrollWidth - innerWidth reads 0.
    const viewport = document.querySelector('meta[name="viewport"]')
    const content = viewport?.getAttribute('content') ?? ''
    viewport?.setAttribute('content', `${content}, minimum-scale=1`)
    return () => {
      document.title = before
      viewport?.setAttribute('content', content)
    }
  }, [])

  return (
    <div className="ps">
      <p className="ps-demo">Demo page with deliberate faults, made for testing Pocket Check.</p>
      <header className="ps-head">
        <span className="ps-name">Pinecone Supply</span>
        <div className="ps-icons">
          {ICONS.map(({ name, shape }) => (
            <button
              type="button"
              className="ps-icon"
              key={name}
              aria-label={name}
              onClick={() => setNotice(`${name} is not part of this demo.`)}
            >
              <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                <path d={shape} />
              </svg>
            </button>
          ))}
        </div>
        <button type="button" className="ps-menubtn" aria-expanded={open} onClick={() => setOpen(!open)}>
          Menu
        </button>
      </header>
      {open && (
        <nav className="ps-menu" aria-label="Shop menu" onClick={() => setOpen(false)}>
          <Links />
        </nav>
      )}
      <p className="ps-notice" role="status">
        {notice}
      </p>
      <main>
        <section className="ps-hero">
          <h1>Small gear for long weekends</h1>
          <p>Four things we pack every time. Join to hear when new ones arrive.</p>
          <button type="button" className="ps-btn" onClick={() => setNotice('This is a demo, so no account was made.')}>
            Sign up
          </button>
        </section>
        <p className="ps-banner">{OFFER}</p>
        <section id="products" className="ps-section">
          <h2>Products</h2>
          <ul>
            {PRODUCTS.map(({ name, note, price }) => {
              const listed = added.includes(name)
              return (
                <li className="ps-item" key={name}>
                  <div>
                    <h3>{name}</h3>
                    <p>
                      {note} · {price}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="ps-add"
                    disabled={listed}
                    aria-label={`${listed ? 'Added' : 'Add to list'}: ${name}`}
                    onClick={() => setAdded([...added, name])}
                  >
                    {listed ? 'Added' : 'Add to list'}
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
        <section className="ps-section" aria-labelledby="ps-list">
          <h2 id="ps-list">Your list</h2>
          {added.length === 0 ? (
            <p>Nothing on your list yet.</p>
          ) : (
            <ul>
              {added.map((name) => (
                <li className="ps-listed" key={name}>
                  {name}
                </li>
              ))}
            </ul>
          )}
        </section>
        <section id="about" className="ps-section">
          <h2>About</h2>
          <p>Pinecone Supply is an invented shop. Its products and prices are not real.</p>
        </section>
      </main>
      <footer id="contact" className="ps-foot">
        <p>Contact: the counter is pretend, so nobody will answer.</p>
        <nav aria-label="Footer">
          <Links />
        </nav>
      </footer>
    </div>
  )
}
