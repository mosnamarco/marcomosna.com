import { createFileRoute } from '@tanstack/react-router'
import { MotionConfig, motion } from 'motion/react'
import SelectedWork from '../components/SelectedWork'
import ContactSection from '../components/ContactSection'
import type { Variants } from 'motion/react'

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

export const Route = createFileRoute('/')({ component: App })

function App() {
  return (
    <MotionConfig reducedMotion="user">
      <main>
        <noscript>
          <style>{`.hero-portrait, .hero-content *, .selected-work, .project-planner, .inquiry-form { opacity: 1 !important; transform: none !important; }`}</style>
        </noscript>
        <section className="home-hero" aria-labelledby="hero-heading">
          <motion.figure
            className="hero-portrait"
            initial={{ x: -80, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ duration: 1.1, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <figcaption>scraped from my LinkedIn profile :&gt;</figcaption>
            <div className="hero-photo">
              <img
                src="https://media.licdn.com/dms/image/v2/D5603AQEHfh9OLvDwKQ/profile-displayphoto-scale_200_200/B56aIbiD3GG0Ac-/0/1795758245815?e=1797465600&v=beta&t=jROTAl3K2d3XY8thVc-ByPCFUCkoqivPDv8d_4njtks"
                alt="Marco outdoors, wearing a red jacket and black cap"
                width={400}
                height={400}
                fetchPriority="high"
              />
            </div>
            <div className="hero-name">
              <span className="z-1">MARCO D.</span> MOSNA
            </div>
          </motion.figure>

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
            <motion.h1 id="hero-heading" variants={heroItem}>
              I build websites and tools that work for your business.
            </motion.h1>
            <motion.p variants={heroItem}>
              <strong>Hi, I’m Marco.</strong> A full-stack developer in the
              Philippines with 2+ years of experience.
            </motion.p>
            <motion.p variants={heroItem}>
              I take ownership from the first idea to launch—and keep things
              running after.
            </motion.p>
            <motion.hr variants={heroItem} />
            <motion.nav
              className="hero-links"
              aria-label="Explore my work and contact me"
              variants={heroItem}
            >
              <motion.a href="#work" variants={heroItem}>
                What I’ve built <span aria-hidden="true">→</span>
              </motion.a>
              <motion.a
                className="hero-contact"
                href="#contact"
                variants={heroItem}
              >
                Get in touch <span aria-hidden="true">→</span>
                <small>Available for client work*</small>
              </motion.a>
            </motion.nav>
          </motion.div>
        </section>
        <SelectedWork />
        <ContactSection />
      </main>
    </MotionConfig>
  )
}
