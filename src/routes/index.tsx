import { Link, createFileRoute } from '@tanstack/react-router'
import { MotionConfig, motion } from 'motion/react'
import { useEffect } from 'react'
import SelectedWork from '../components/SelectedWork'
import PortraitImage from '../components/PortraitImage'
import ContactSection from '../components/ContactSection'
import { getCurrentSection } from '../lib/current-section'
import { getPublicContent } from '../lib/content-functions'
import type { Variants } from 'motion/react'

const MotionLink = motion.create(Link)

const heroItem: Variants = {
  hidden: { x: 56, opacity: 0 },
  visible: {
    x: 0,
    opacity: 1,
    transition: {
      duration: 0.9,
      ease: [0.22, 1, 0.36, 1],
      delayChildren: 0.18,
      staggerChildren: 0.18,
    },
  },
}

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
    <MotionConfig reducedMotion="user">
      <main>
        <noscript>
          <style>{`.hero-portrait, .hero-content *, .selected-work, .project-planner, .inquiry-form { opacity: 1 !important; transform: none !important; }`}</style>
        </noscript>
        <section id="home" className="home-hero" aria-labelledby="hero-heading">
          <div className="hero-frame">
            <span className="hero-frost" aria-hidden="true" />
            <motion.div
              className="hero-content"
              initial="hidden"
              animate="visible"
              variants={{
                hidden: {},
                visible: {
                  transition: { delayChildren: 0.4, staggerChildren: 0.18 },
                },
              }}
            >
              <motion.div className="hero-name" variants={heroItem}>
                <span>MARCO D. MOSNA — FULL-STACK DEVELOPER</span>
              </motion.div>
              <motion.h1 id="hero-heading" variants={heroItem}>
                I build fast websites and custom tools that bring in clients and
                save you hours.
              </motion.h1>
              <motion.p variants={heroItem}>
                Based in the Philippines with 2+ years of experience. I handle
                everything from the first wireframe to launch—and stick around
                to keep things running smoothly.
              </motion.p>
              <motion.nav
                className="hero-links"
                aria-label="Explore my work and contact me"
                variants={heroItem}
              >
                <MotionLink
                  className="hero-contact"
                  to="/"
                  hash="contact"
                  variants={heroItem}
                >
                  Start a project <span aria-hidden="true">→</span>
                </MotionLink>
                <MotionLink to="/" hash="work" variants={heroItem}>
                  See my work <span aria-hidden="true">→</span>
                </MotionLink>
              </motion.nav>
            </motion.div>
            <motion.figure
              className="hero-portrait"
              initial={{ x: -80, opacity: 0 }}
              animate={{ x: 0, opacity: 1 }}
              transition={{
                duration: 1.1,
                delay: 0.2,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {content.header.caption && (
                <figcaption>{content.header.caption}</figcaption>
              )}
              <div className="hero-photo-container">
                <PortraitImage
                  src={content.header.imageUrl}
                  alt={content.header.imageAlt}
                />
              </div>
            </motion.figure>
          </div>
        </section>
        <SelectedWork projects={content.projects} />
        <ContactSection />
      </main>
    </MotionConfig>
  )
}
