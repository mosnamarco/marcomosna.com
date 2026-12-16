import { Link, createFileRoute } from '@tanstack/react-router'
import { useEffect } from 'react'
import { FolderOpen, MessageCircle } from 'lucide-react'
import SelectedWork from '../components/SelectedWork'
import ContactSection from '../components/ContactSection'
import HeroBackdrop from '../components/HeroBackdrop'
import { getCurrentSection } from '../lib/current-section'
import { getPublicContent } from '../lib/content-functions'

export const Route = createFileRoute('/')({
  loader: () => getPublicContent(),
  head: () => ({
    meta: [
      { title: 'Marco D. Mosna | Full-Stack Developer in the Philippines' },
      {
        name: 'description',
        content:
          'I’m Marco, a full-stack developer in the Philippines building websites and business tools from idea to launch. Explore my work and get in touch.',
      },
    ],
  }),
  component: App,
})

function App() {
  const content = Route.useLoaderData()
  const navigate = Route.useNavigate()
  useEffect(() => {
    if (!content) return
    const sections = ['home', 'work', 'contact'].map((id) =>
      document.getElementById(id)!,
    )
    let timer: ReturnType<typeof setTimeout>

    const updateSection = () => {
      const hash = getCurrentSection(
        sections.map((section) => ({
          id: section.id,
          top: section.getBoundingClientRect().top + window.scrollY,
        })),
        window.scrollY,
        window.innerHeight,
        document.documentElement.scrollHeight,
      )
      if (
        !hash ||
        (window.location.hash === `#${hash}` &&
          window.history.state?.scrolledSection === hash)
      ) {
        return
      }

      void navigate({
        hash,
        state: (previous) => ({ ...previous, scrolledSection: hash }),
        replace: true,
        resetScroll: false,
        hashScrollIntoView: false,
      })
    }

    const onScroll = () => {
      clearTimeout(timer)
      timer = setTimeout(updateSection, 150)
    }

    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      clearTimeout(timer)
      window.removeEventListener('scroll', onScroll)
    }
  }, [navigate, content])

  if (!content)
    return (
      <main
        className="policy-page"
        aria-labelledby="content-unavailable-heading"
      >
        <h1 id="content-unavailable-heading">
          Portfolio temporarily unavailable
        </h1>
        <p>
          Please try again later or email{' '}
          <a href="mailto:hello@marcomosna.com">hello@marcomosna.com</a>.
        </p>
        <a href="/">Try again</a>
      </main>
    )

  return (
    <main className="design-preview homepage">
      <noscript>
        <style>{`.preview-work-heading, .project-planner, .inquiry-form { opacity: 1 !important; transform: none !important; }`}</style>
      </noscript>
      <section
        id="home"
        className="preview-hero"
        aria-labelledby="hero-heading"
      >
        <HeroBackdrop />
        <div className="preview-hero-grid">
          <div>
            <p className="preview-kicker">
              MARCO D. MOSNA / FULL-STACK DEVELOPER / PHILIPPINES
            </p>
            <h1 id="hero-heading">
              Good ideas deserve <em>thoughtful builds.</em>
            </h1>
            <p className="preview-lede">
              I turn ideas into websites and tools that work for real
              people—from the first conversation to launch and beyond.
            </p>
            <nav
              className="preview-actions"
              aria-label="Explore my work and contact me"
            >
              <Link className="preview-primary" to="/" hash="work">
                Explore selected work{' '}
                <FolderOpen
                  className="preview-icon"
                  size={16}
                  aria-hidden="true"
                />
              </Link>
              <Link
                className="preview-secondary hover:underline"
                to="/"
                hash="contact"
              >
                Start a conversation{' '}
                <MessageCircle
                  className="preview-icon ml-3"
                  size={16}
                  aria-hidden="true"
                />
              </Link>
            </nav>
          </div>
          <aside className="preview-hero-note" aria-label="Approach">
            <span className="preview-star" aria-hidden="true">
              ✳
            </span>
            <p>
              Consider the people.
              <br />
              Understand the constraints.
              <br />
              Build with intention.
            </p>
            <span className="preview-note-label">
              A practical approach to ambitious ideas
            </span>
          </aside>
        </div>
        <div className="preview-hero-bottom home-scroll-cue">
          <span>Scroll to explore ↓</span>
        </div>
      </section>
      <SelectedWork projects={content.projects} />
      <ContactSection />
    </main>
  )
}
