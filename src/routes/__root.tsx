import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { TanStackDevtools } from '@tanstack/react-devtools'
import { useEffect } from 'react'
import DecorativeBackdrop from '../components/DecorativeBackdrop'
import Footer from '../components/Footer'
import Header from '../components/Header'
import NotFound from '../components/NotFound'
import { securityHeaders } from '../lib/security-headers'

import appCss from '../styles.css?url'

export const Route = createRootRoute({
  headers: () => securityHeaders,
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'Marco Mosna',
      },
    ],
    links: [
      {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/images/marcomosna-logo.svg',
      },
      {
        rel: 'stylesheet',
        href: appCss,
      },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})

function RootDocument({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const loadFont = () => {
      if (document.querySelector('link[href="/fonts/manrope.css"]')) return
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = '/fonts/manrope.css'
      document.head.appendChild(link)
    }

    if (document.readyState === 'complete') loadFont()
    else window.addEventListener('load', loadFont, { once: true })
    return () => window.removeEventListener('load', loadFont)
  }, [])

  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="font-sans antialiased [overflow-wrap:anywhere]">
        <div className="relative isolate flow-root">
          <DecorativeBackdrop />
          <Header />
          {children}
        </div>
        <Footer />
        {import.meta.env.DEV && (
          <TanStackDevtools
            config={{
              position: 'bottom-right',
            }}
            plugins={[
              {
                name: 'Tanstack Router',
                render: <TanStackRouterDevtoolsPanel />,
              },
            ]}
          />
        )}
        <Scripts />
      </body>
    </html>
  )
}
