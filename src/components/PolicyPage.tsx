import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

type PolicyPageProps = {
  title: string
  children: ReactNode
}

export default function PolicyPage({ title, children }: PolicyPageProps) {
  return (
    <main className="policy-page" aria-labelledby="policy-heading">
      <Link to="/">← Back to home</Link>
      <h1 id="policy-heading">{title}</h1>
      <p className="policy-updated">
        Last updated: <time dateTime="2026-11-30">November 30, 2026</time>
      </p>
      {children}
      <nav className="policy-navigation" aria-label="Legal information">
        <Link to="/legal">Legal & terms of use</Link>
        <Link to="/privacy">Privacy policy</Link>
      </nav>
    </main>
  )
}
