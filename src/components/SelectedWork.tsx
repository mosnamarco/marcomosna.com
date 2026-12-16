import ProjectCard from './ProjectCard'
import * as motion from 'motion/react-m'
import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import SectionDivider from './SectionDivider'
import { projectCardProps } from '../lib/content'
import type { ContentProject } from '../lib/content'

export default function SelectedWork({
  projects,
}: {
  projects: ContentProject[]
}) {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    const query = window.matchMedia('(max-width: 600px)')
    const updateLayout = () => setIsMobile(query.matches)
    updateLayout()
    query.addEventListener('change', updateLayout)
    return () => query.removeEventListener('change', updateLayout)
  }, [])

  return (
    <motion.section
      id="work"
      className="selected-work"
      aria-labelledby="work-heading"
      initial={{ y: 72, opacity: 0 }}
      whileInView={{ y: 0, opacity: 1 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 1, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
    >
      <SectionDivider id="work-heading">
        <Link to="/" hash="work">
          selected client work.
        </Link>
      </SectionDivider>
      <p id="work-scroll-help" className="project-scroll-help">
        Scroll or swipe to explore. Use the arrow keys when focused.
      </p>
      <div
        className="project-carousel"
        role="region"
        aria-label="Client projects"
        aria-describedby={isMobile ? 'work-scroll-help' : undefined}
        tabIndex={isMobile ? 0 : undefined}
        onKeyDown={(event) => {
          if (!isMobile) return
          if (event.target !== event.currentTarget) return
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
            return
          event.preventDefault()
          const track = event.currentTarget
          const card = track.firstElementChild
          if (!card) return
          const step =
            card.getBoundingClientRect().width +
            parseFloat(getComputedStyle(track).columnGap)
          track.scrollTo({
            left:
              event.key === 'Home'
                ? 0
                : event.key === 'End'
                  ? track.scrollWidth
                  : track.scrollLeft +
                    (event.key === 'ArrowRight' ? step : -step),
            behavior: 'instant',
          })
        }}
      >
        {projects.map((project) => (
          <ProjectCard key={project.id} {...projectCardProps(project)} />
        ))}
      </div>
    </motion.section>
  )
}
