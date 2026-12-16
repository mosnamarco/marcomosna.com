import { Link, useRouterState } from '@tanstack/react-router'

function HeaderNavigation() {
  return (
    <nav className="site-navigation" aria-label="Main navigation">
      <Link to="/" hash="work">Work</Link>
      <Link to="/" hash="contact">Contact</Link>
      <span className="site-availability">Available for client work</span>
    </nav>
  )
}

export default function Header() {
  const isHome = useRouterState({ select: (state) => state.location.pathname === '/' })
  return (
    <header className={isHome ? 'site-header site-header-home' : 'site-header'}>
      <Link to="/" hash="home" className={isHome ? 'preview-brand' : 'site-logo'}>
        {isHome ? 'marcomosna.com' : <img
          src="/images/marcomosna-logo.svg"
          alt="marcomosna.com — Home"
          width={64}
          height={64}
        />}
      </Link>
      <HeaderNavigation />
    </header>
  )
}
