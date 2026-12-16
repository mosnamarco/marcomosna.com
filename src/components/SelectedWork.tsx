import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import ProjectCard from './ProjectCard'
import { projectCardProps } from '../lib/content'
import type { ContentProject } from '../lib/content'

export default function SelectedWork({
  projects,
}: {
  projects: ContentProject[]
}) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [activeProject, setActiveProject] = useState(0)
  const requestedProject = useRef(0)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current)
    },
    [],
  )

  const goToProject = (index: number) => {
    if (index < 0 || index >= projects.length) return
    const track = trackRef.current
    const target = track?.children.item(index)
    if (track && target instanceof HTMLElement) {
      if (scrollTimer.current) clearTimeout(scrollTimer.current)
      requestedProject.current = index
      setActiveProject(index)
      track.scrollTo({ left: target.offsetLeft, behavior: 'auto' })
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return
    const destination =
      event.key === 'ArrowRight'
        ? requestedProject.current + 1
        : event.key === 'ArrowLeft'
          ? requestedProject.current - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? projects.length - 1
              : null
    if (destination === null) return
    event.preventDefault()
    goToProject(destination)
  }

  return (
    <section id="work" className="preview-work" aria-labelledby="work-heading">
      <div className="preview-section-top">
        <span>SELECTED WORK</span>
        <span>A selection of recent projects</span>
      </div>
      <div className="preview-work-heading">
        <h2 id="work-heading">
          Work with
          <br />
          <em>purpose.</em>
        </h2>
        <p>A selection of projects and the work behind them.</p>
      </div>
      {projects.length === 0 ? (
        <p>No projects to show yet.</p>
      ) : (
        <>
          {projects.length > 1 && (
            <div
              className="preview-carousel-controls"
              aria-label="Project navigation"
            >
              <span id="work-carousel-help">
                Swipe or use the buttons. On the focused project area, use Left
                and Right arrows, Home, or End.
              </span>
              <div>
                <button
                  type="button"
                  onClick={() => goToProject(requestedProject.current - 1)}
                  aria-disabled={activeProject === 0}
                  aria-label="Previous project"
                  aria-controls="work-projects"
                >
                  ←
                </button>
                <span aria-live="polite" aria-atomic="true">
                  {activeProject + 1} / {projects.length}
                </span>
                <button
                  type="button"
                  onClick={() => goToProject(requestedProject.current + 1)}
                  aria-disabled={activeProject === projects.length - 1}
                  aria-label="Next project"
                  aria-controls="work-projects"
                >
                  →
                </button>
              </div>
            </div>
          )}
          <div
            id="work-projects"
            ref={trackRef}
            className="preview-projects"
            role="region"
            aria-roledescription="carousel"
            aria-label="Selected projects"
            aria-describedby={
              projects.length > 1 ? 'work-carousel-help' : undefined
            }
            tabIndex={0}
            onKeyDown={onKeyDown}
            onScroll={(event) => {
              const track = event.currentTarget
              if (scrollTimer.current) clearTimeout(scrollTimer.current)
              scrollTimer.current = setTimeout(() => {
                const children = Array.from(track.children).filter(
                  (child): child is HTMLElement => child instanceof HTMLElement,
                )
                if (!children.length) return
                const nearest = children.reduce(
                  (best, child, index) =>
                    Math.abs(child.offsetLeft - track.scrollLeft) <
                    Math.abs(children[best].offsetLeft - track.scrollLeft)
                      ? index
                      : best,
                  0,
                )
                requestedProject.current = nearest
                setActiveProject(nearest)
              }, 150)
            }}
          >
            {projects.map((project, index) => (
              <ProjectCard
                key={project.id}
                {...projectCardProps(project)}
                variant="showcase"
                position={index + 1}
              />
            ))}
          </div>
        </>
      )}
    </section>
  )
}
