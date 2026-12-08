import { Link } from '@tanstack/react-router'

export default function Header() {
  return (
    <header className="site-header">
      <Link to="/" hash="home" className="site-logo">
        <img
          src="/images/marcomosna-logo.svg"
          alt="marcomosna.com — Home"
          width={64}
          height={64}
        />
      </Link>
      <nav aria-label="Main navigation">
        <Link to="/" hash="work">
          Work
        </Link>
        <Link to="/" hash="contact">
          Contact
        </Link>
        <span className="site-availability">Available for client work</span>
      </nav>
    </header>
  )
}
