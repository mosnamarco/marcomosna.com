import { Link } from '@tanstack/react-router'

export default function NotFound() {
  return (
    <main className="policy-page" aria-labelledby="not-found-heading">
      <h1 id="not-found-heading">404 — Page not found</h1>
      <p>The page you’re looking for doesn’t exist or has been moved.</p>
      <Link to="/">← Back to home</Link>
    </main>
  )
}
