import { createFileRoute } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import FallbackImage from '../components/FallbackImage'
import { getPublicContent } from '../lib/content-functions'

export const Route = createFileRoute('/design-preview')({
  loader: () => getPublicContent(),
  head: () => ({
    meta: [
      { title: 'Design preview | Marco Mosna' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  component: DesignPreview,
})

function DesignPreview() {
  const content = Route.useLoaderData()
  const projects = content?.projects ?? []
  const trackRef = useRef<HTMLDivElement>(null)
  const [activeProject, setActiveProject] = useState(0)

  const goToProject = (index: number) => {
    if (index < 0 || index >= projects.length) return
    const track = trackRef.current
    const target = track?.children.item(index)
    if (track && target instanceof HTMLElement) {
      track.scrollTo({ left: target.offsetLeft, behavior: 'instant' })
    }
  }

  const handleCarouselKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    const destination = event.key === 'ArrowRight' ? activeProject + 1 : event.key === 'ArrowLeft' ? activeProject - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? projects.length - 1 : null
    if (destination === null) return
    event.preventDefault()
    goToProject(destination)
  }

  return (
    <main className="design-preview">
      <div className="preview-notice">
        <strong>Design preview</strong>
        <span>Design concept · Project content comes from the existing portfolio</span>
      </div>

      <section className="preview-hero" aria-labelledby="preview-title">
        <div className="preview-eyebrow"><span>Independent developer</span><span>Based in the Philippines ↗</span></div>
        <div className="preview-hero-grid">
          <div>
            <p className="preview-kicker">MARCO D. MOSNA / FULL-STACK DEVELOPER</p>
            <h1 id="preview-title">Good ideas deserve <em>thoughtful builds.</em></h1>
            <p className="preview-lede">I turn ideas into websites and tools that work for real people—from the first conversation to launch and beyond.</p>
            <div className="preview-actions">
              <a className="preview-primary" href="#preview-work">Explore selected work <span aria-hidden="true">↘</span></a>
              <a className="preview-text-link" href="#preview-contact">Start a conversation <span aria-hidden="true">↗</span></a>
            </div>
          </div>
          <aside className="preview-hero-note" aria-label="Approach">
            <span className="preview-star" aria-hidden="true">✳</span>
            <p>Consider the people.<br />Understand the constraints.<br />Build with intention.</p>
            <span className="preview-note-label">A practical approach to ambitious ideas</span>
          </aside>
        </div>
        <div className="preview-hero-bottom"><span>Design-minded development</span><span>Scroll to explore ↓</span></div>
      </section>

      <section id="preview-work" className="preview-work" aria-labelledby="preview-work-title">
        <div className="preview-section-top"><span>01 / SELECTED WORK</span><span>A selection of recent projects</span></div>
        <div className="preview-work-heading"><h2 id="preview-work-title">Work with<br /><em>purpose.</em></h2><p>A selection of projects and the work behind them.</p></div>
        {!content ? <p>Project details are temporarily unavailable. Please try again later.</p> : projects.length === 0 ? <p>No projects to show yet.</p> : <>
        {projects.length > 1 && (
        <div className="preview-carousel-controls" aria-label="Project navigation">
          <span id="preview-carousel-help">Swipe or use the buttons. On the focused project area, use Left and Right arrows, Home, or End.</span>
          <div>
            <button type="button" onClick={() => goToProject(activeProject - 1)} aria-disabled={activeProject === 0} aria-label="Previous project" aria-controls="preview-projects">←</button>
            <span aria-live="polite" aria-atomic="true">{activeProject + 1} / {projects.length}</span>
            <button type="button" onClick={() => goToProject(activeProject + 1)} aria-disabled={activeProject === projects.length - 1} aria-label="Next project" aria-controls="preview-projects">→</button>
          </div>
        </div>
        )}
        <div id="preview-projects" ref={trackRef} className="preview-projects" role="region" aria-roledescription="carousel" aria-label="Selected projects" aria-describedby={projects.length > 1 ? 'preview-carousel-help' : undefined} tabIndex={0} onKeyDown={handleCarouselKey} onScroll={(event) => {
          const track = event.currentTarget
          const children = Array.from(track.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
          const nearest = children.reduce((best, child, index) => Math.abs(child.offsetLeft - track.scrollLeft) < Math.abs(children[best].offsetLeft - track.scrollLeft) ? index : best, 0)
          setActiveProject(nearest)
        }}>
          {projects.map((project, index) => (
            <article className="preview-project" key={project.id} aria-label={`${index + 1} of ${projects.length}: ${project.title}`}>
              <div className="preview-project-visual preview-project-image">
                <FallbackImage src={project.imageUrl} variant="project" alt={project.imageAlt} width={1280} height={720} loading="lazy" fallback={<div className="preview-image-placeholder"><span>{project.title}</span><small>Project preview unavailable</small></div>} />
              </div>
              <div className="preview-project-meta"><span>{String(index + 1).padStart(2, '0')} / SELECTED WORK</span></div>
              <h3>{project.title}</h3>
              <p>{project.summary}</p>
              <p>{project.contribution}</p>
              {project.technologies.length > 0 && <p className="preview-technologies"><strong>Tools</strong> {project.technologies.map((technology) => technology.name).join(' · ')}</p>}
              {project.linkUrl ? <a className="preview-project-link" href={project.linkUrl} target="_blank" rel="noopener noreferrer">{project.linkLabel} <span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span></a> : <span className="preview-project-link preview-muted">{project.linkLabel}</span>}
            </article>
          ))}
        </div>
        </>}
      </section>

      <section id="preview-contact" className="preview-contact"><div><p className="preview-kicker">HAVE AN IDEA?</p><h2>Let’s make<br /><em>a plan.</em></h2><p className="preview-contact-intro">Tell me what you’re working on, what matters most, and the constraints you’re working within.</p></div><form className="inquiry-form preview-inquiry" aria-label="Project inquiry preview" aria-describedby="preview-inquiry-note" onSubmit={(event) => event.preventDefault()}>
        <fieldset><legend>What can I help you build?</legend><label className="inquiry-option"><input type="radio" name="preview-project-type" value="website" /><span>A website from scratch</span></label><label className="inquiry-option"><input type="radio" name="preview-project-type" value="tool" /><span>An internal tool for my business</span></label><label className="inquiry-option"><input type="radio" name="preview-project-type" value="prototype" /><span>A prototype ready for real users</span></label></fieldset>
        <label htmlFor="preview-details">Tell me about your project</label><textarea id="preview-details" rows={4} placeholder="Your goal, must-haves, and ideal timeline…" />
        <label htmlFor="preview-email">Your email</label><input id="preview-email" type="email" autoComplete="email" placeholder="you@example.com" />
        <button type="submit" disabled>Send inquiry <span aria-hidden="true">→</span></button><p id="preview-inquiry-note">Design preview only. This form does not send or store your details. To get in touch, email <a href="mailto:hello@marcomosna.com">hello@marcomosna.com</a>.</p>
      </form></section>
    </main>
  )
}
