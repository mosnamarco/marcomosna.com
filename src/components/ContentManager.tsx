import { useEffect, useRef, useState } from 'react'
import { MotionConfig, motion, useReducedMotion } from 'motion/react'
import { useBlocker } from '@tanstack/react-router'
import AnimatedDetails from './AnimatedDetails'
import ImageUpload from './ImageUpload'
import { isMediaPath } from '../lib/media'
import SectionDivider from './SectionDivider'
import ProjectCard from './ProjectCard'
import PortraitImage from './PortraitImage'
import { projectCardProps } from '../lib/content'
import { mapContentImages, prepareImageSave } from '../lib/staged-images'
import type { StagedImage } from '../lib/staged-images'
import { saveContent } from '../lib/content-functions'
import type { ContentProject, SiteContent } from '../lib/content'

export default function ContentManager({
  initialContent,
}: {
  initialContent: SiteContent
}) {
  const [content, setContent] = useState(initialContent)
  const [saved, setSaved] = useState(JSON.stringify(initialContent))
  const [pending, setPending] = useState(false)
  const staged = useRef(new Map<string, StagedImage>())
  const [status, setStatus] = useState('')
  const [removeId, setRemoveId] = useState<string | null>(null)
  const [newProjectId, setNewProjectId] = useState<string | null>(null)
  const [previewId, setPreviewId] = useState<string | null>(null)
  const saving = useRef(false)
  const reducedMotion = useReducedMotion()
  function selectImage(file: File | null) {
    if (!file) return ''
    const src = URL.createObjectURL(file)
    staged.current.set(src, { file })
    return src
  }

  function previewImage(src: string) {
    return isMediaPath(src) || staged.current.has(src) ? src : ''
  }

  useEffect(() => {
    const selected = new Set<string>()
    mapContentImages(content, (src) => {
      selected.add(src)
      return src
    })
    for (const src of staged.current.keys()) {
      if (!selected.has(src)) {
        URL.revokeObjectURL(src)
        staged.current.delete(src)
      }
    }
  }, [content])

  useEffect(() => {
    const images = staged.current
    return () => {
      for (const src of images.keys()) URL.revokeObjectURL(src)
      images.clear()
    }
  }, [])
  const dirty = JSON.stringify(content) !== saved
  const previewProject = content.projects.find(
    (project) => project.id === previewId,
  )

  useBlocker({
    shouldBlockFn: () =>
      pending ||
      (dirty &&
        !window.confirm('Discard unsaved changes and leave this page?')),
    enableBeforeUnload: dirty || pending,
    disabled: !dirty && !pending,
  })

  function updateProject(id: string, changes: Partial<ContentProject>) {
    setContent((current) => ({
      ...current,
      projects: current.projects.map((project) =>
        project.id === id ? { ...project, ...changes } : project,
      ),
    }))
    setStatus('')
  }

  function moveProject(index: number, direction: -1 | 1) {
    setContent((current) => {
      const projects = [...current.projects]
      const next = index + direction
      if (next < 0 || next >= projects.length) return current
      ;[projects[index], projects[next]] = [projects[next], projects[index]]
      return { ...current, projects }
    })
    setStatus('Project order updated. Save changes to publish.')
  }

  return (
    <MotionConfig reducedMotion="user">
      <main
        className="policy-page content-manager"
        aria-labelledby="content-heading"
      >
        <div className="content-heading-row">
          <div>
            <p className="content-eyebrow">ADMIN / CONTENT</p>
            <h1 id="content-heading">Content manager</h1>
          </div>
          <a href="/" target="_blank" rel="noopener noreferrer">
            View site <span className="sr-only">(opens in a new tab)</span> ↗
          </a>
        </div>
        <p className="content-intro">
          Keep your portrait and selected work up to date. Changes go live when
          you save.
        </p>
        <div className="content-workspace">
          <form
            className="inquiry-form"
            aria-describedby="content-status"
            aria-busy={pending}
            onSubmit={async (event) => {
              event.preventDefault()
              if (saving.current || !dirty) return
              saving.current = true
              setPending(true)
              setStatus('Saving changes…')
              try {
                const validated = await prepareImageSave(
                  content,
                  staged.current,
                )
                const result = await saveContent({ data: validated })
                if (result.ok) {
                  setContent(result.content)
                  setSaved(JSON.stringify(result.content))
                  setStatus('Saved. Your changes are live on the site.')
                } else {
                  setStatus(result.message)
                }
              } catch (error) {
                setStatus(
                  `${error instanceof Error ? error.message : 'Unable to save.'} Your edits are still here. Please try saving again.`,
                )
              } finally {
                saving.current = false
                setPending(false)
              }
            }}
          >
            <fieldset className="content-fields" disabled={pending}>
              <legend className="sr-only">Site content</legend>
              <section
                className="content-group"
                aria-labelledby="header-image-heading"
                onFocusCapture={() => setPreviewId(null)}
              >
                <SectionDivider id="header-image-heading">
                  header image.
                </SectionDivider>
                <div className="inquiry-form">
                  <ImageUpload
                    id="header-image"
                    label="Header image"
                    hint="Square images work best."
                    value={content.header.imageUrl}
                    onChange={(file) => {
                      setContent({
                        ...content,
                        header: {
                          ...content.header,
                          imageUrl: selectImage(file),
                        },
                      })
                      setStatus('')
                    }}
                  />
                  <label htmlFor="header-image-alt">Image description</label>
                  <input
                    id="header-image-alt"
                    required={!!content.header.imageUrl}
                    maxLength={300}
                    value={content.header.imageAlt}
                    onChange={(event) => {
                      setContent({
                        ...content,
                        header: {
                          ...content.header,
                          imageAlt: event.target.value,
                        },
                      })
                      setStatus('')
                    }}
                  />
                  <label htmlFor="header-caption">
                    Caption <span className="content-optional">(optional)</span>
                  </label>
                  <input
                    id="header-caption"
                    maxLength={300}
                    value={content.header.caption}
                    onChange={(event) => {
                      setContent({
                        ...content,
                        header: {
                          ...content.header,
                          caption: event.target.value,
                        },
                      })
                      setStatus('')
                    }}
                  />
                </div>
              </section>
              <section
                className="content-projects-section"
                aria-labelledby="projects-heading"
              >
                <SectionDivider id="projects-heading">
                  selected work.
                </SectionDivider>
                <p className="content-help">
                  Edit a project below. Use Move up and Move down to set the
                  order on your homepage.
                </p>
                {content.projects.length === 0 && (
                  <p>No projects yet. Add your first project below.</p>
                )}
                <ol className="content-project-list">
                  {content.projects.map((project, index) => (
                    <motion.li
                      layout="position"
                      transition={{
                        duration: reducedMotion ? 0 : 0.2,
                        ease: 'easeOut',
                      }}
                      className="content-project content-group"
                      key={project.id}
                      onFocusCapture={() => setPreviewId(project.id)}
                    >
                      <div className="content-project-heading">
                        <h3>
                          <span className="content-number">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          {project.title || 'Untitled project'}
                        </h3>
                        <div className="content-actions">
                          <button
                            className="content-secondary"
                            type="button"
                            disabled={index === 0}
                            aria-label={`Move up: ${project.title || 'Untitled project'}`}
                            onClick={() => moveProject(index, -1)}
                          >
                            Move up
                          </button>
                          <button
                            className="content-secondary"
                            type="button"
                            disabled={index === content.projects.length - 1}
                            aria-label={`Move down: ${project.title || 'Untitled project'}`}
                            onClick={() => moveProject(index, 1)}
                          >
                            Move down
                          </button>
                          <button
                            className="content-secondary"
                            type="button"
                            aria-label={`Remove: ${project.title || 'Untitled project'}`}
                            onClick={() => setRemoveId(project.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                      {removeId === project.id && (
                        <div
                          className="content-remove"
                          role="group"
                          aria-label="Confirm removal"
                        >
                          <p>
                            Remove “{project.title || 'Untitled project'}”? This
                            takes effect when you save.
                          </p>
                          <div className="content-actions">
                            <button
                              type="button"
                              onClick={() => {
                                setContent({
                                  ...content,
                                  projects: content.projects.filter(
                                    (item) => item.id !== project.id,
                                  ),
                                })
                                setRemoveId(null)
                                setStatus(
                                  'Project removed from your edits. Save changes to publish.',
                                )
                                document.getElementById('add-project')?.focus()
                              }}
                            >
                              Remove project
                            </button>
                            <button
                              className="content-secondary"
                              type="button"
                              onClick={() => setRemoveId(null)}
                            >
                              Keep project
                            </button>
                          </div>
                        </div>
                      )}
                      <AnimatedDetails
                        onOpen={() => setPreviewId(project.id)}
                        defaultOpen={newProjectId === project.id}
                        label={
                          <>
                            Edit project{' '}
                            <span className="sr-only">
                              {project.title || 'Untitled project'}
                            </span>
                          </>
                        }
                      >
                        <div className="content-project-editor inquiry-form">
                          <label htmlFor={`${project.id}-title`}>Title</label>
                          <input
                            id={`${project.id}-title`}
                            required
                            maxLength={200}
                            value={project.title}
                            onChange={(event) =>
                              updateProject(project.id, {
                                title: event.target.value,
                              })
                            }
                          />
                          <label htmlFor={`${project.id}-summary`}>
                            Summary
                          </label>
                          <textarea
                            id={`${project.id}-summary`}
                            required
                            maxLength={2000}
                            value={project.summary}
                            onChange={(event) =>
                              updateProject(project.id, {
                                summary: event.target.value,
                              })
                            }
                          />
                          <label htmlFor={`${project.id}-contribution`}>
                            Your contribution
                          </label>
                          <textarea
                            id={`${project.id}-contribution`}
                            required
                            maxLength={4000}
                            value={project.contribution}
                            onChange={(event) =>
                              updateProject(project.id, {
                                contribution: event.target.value,
                              })
                            }
                          />
                          <ImageUpload
                            id={`${project.id}-image`}
                            label="Preview image (optional)"
                            value={project.imageUrl}
                            onChange={(file) =>
                              updateProject(project.id, {
                                imageUrl: selectImage(file),
                              })
                            }
                          />
                          <label htmlFor={`${project.id}-alt`}>
                            Preview image description
                          </label>
                          <input
                            id={`${project.id}-alt`}
                            required={!!project.imageUrl}
                            maxLength={300}
                            value={project.imageAlt}
                            onChange={(event) =>
                              updateProject(project.id, {
                                imageAlt: event.target.value,
                              })
                            }
                          />
                          <label htmlFor={`${project.id}-label`}>
                            Link label
                          </label>
                          <input
                            id={`${project.id}-label`}
                            required
                            maxLength={200}
                            value={project.linkLabel}
                            onChange={(event) =>
                              updateProject(project.id, {
                                linkLabel: event.target.value,
                              })
                            }
                          />
                          <label htmlFor={`${project.id}-link`}>
                            Project URL{' '}
                            <span className="content-optional">(optional)</span>
                          </label>
                          <input
                            id={`${project.id}-link`}
                            type="url"
                            maxLength={2048}
                            value={project.linkUrl}
                            aria-describedby={`${project.id}-link-help`}
                            onChange={(event) =>
                              updateProject(project.id, {
                                linkUrl: event.target.value,
                              })
                            }
                          />
                          <p
                            id={`${project.id}-link-help`}
                            className="content-help"
                          >
                            Leave the URL empty for internal projects. The label
                            will appear as plain text.
                          </p>
                          <fieldset>
                            <legend>Technologies</legend>
                            <p className="content-help">
                              Shown in the order below. Upload an optional icon,
                              or show the technology name.
                            </p>
                            {project.technologies.map(
                              (technology, technologyIndex) => (
                                <div
                                  className="content-technology"
                                  key={technologyIndex}
                                >
                                  <div className="inquiry-form">
                                    <label
                                      htmlFor={`${project.id}-tech-${technologyIndex}`}
                                    >
                                      Name
                                    </label>
                                    <input
                                      id={`${project.id}-tech-${technologyIndex}`}
                                      required
                                      maxLength={80}
                                      value={technology.name}
                                      onChange={(event) =>
                                        updateProject(project.id, {
                                          technologies:
                                            project.technologies.map(
                                              (item, itemIndex) =>
                                                itemIndex === technologyIndex
                                                  ? {
                                                      ...item,
                                                      name: event.target.value,
                                                    }
                                                  : item,
                                            ),
                                        })
                                      }
                                    />
                                  </div>
                                  <div className="inquiry-form">
                                    <ImageUpload
                                      id={`${project.id}-icon-${technologyIndex}`}
                                      label="Icon (optional)"
                                      value={technology.icon}
                                      onChange={(file) =>
                                        updateProject(project.id, {
                                          technologies:
                                            project.technologies.map(
                                              (item, itemIndex) =>
                                                itemIndex === technologyIndex
                                                  ? {
                                                      ...item,
                                                      icon: selectImage(file),
                                                    }
                                                  : item,
                                            ),
                                        })
                                      }
                                    />
                                  </div>
                                  <button
                                    className="content-secondary"
                                    type="button"
                                    aria-label={`Remove technology ${technologyIndex + 1}: ${technology.name || 'unnamed'}`}
                                    onClick={() =>
                                      updateProject(project.id, {
                                        technologies:
                                          project.technologies.filter(
                                            (_, itemIndex) =>
                                              itemIndex !== technologyIndex,
                                          ),
                                      })
                                    }
                                  >
                                    Remove
                                  </button>
                                </div>
                              ),
                            )}
                            <button
                              className="content-secondary"
                              type="button"
                              disabled={project.technologies.length >= 20}
                              onClick={() =>
                                updateProject(project.id, {
                                  technologies: [
                                    ...project.technologies,
                                    { name: '', icon: '' },
                                  ],
                                })
                              }
                            >
                              Add technology
                            </button>
                          </fieldset>
                        </div>
                      </AnimatedDetails>
                    </motion.li>
                  ))}
                </ol>
                <button
                  id="add-project"
                  className="content-secondary"
                  type="button"
                  disabled={content.projects.length >= 50}
                  onClick={() => {
                    const id = crypto.randomUUID()
                    setContent({
                      ...content,
                      projects: [
                        ...content.projects,
                        {
                          id,
                          title: '',
                          summary: '',
                          contribution: '',
                          imageUrl: '',
                          imageAlt: '',
                          linkLabel: '',
                          linkUrl: '',
                          technologies: [],
                        },
                      ],
                    })
                    setNewProjectId(id)
                    setPreviewId(id)
                    setStatus(
                      'New project added. Fill in its details, then save changes.',
                    )
                    requestAnimationFrame(() =>
                      document.getElementById(`${id}-title`)?.focus(),
                    )
                  }}
                >
                  + Add project
                </button>
              </section>
            </fieldset>
            <div className="content-save-bar">
              <p>{dirty ? 'Unsaved changes' : 'All changes saved'}</p>
              <button type="submit" disabled={pending || !dirty}>
                {pending ? 'Saving…' : 'Save changes'}
              </button>
            </div>
            <p id="content-status" role="status" aria-live="polite">
              {status}
            </p>
          </form>
          <aside
            className="content-live-preview content-group"
            aria-labelledby="content-preview-heading"
          >
            <div className="content-preview-heading">
              <p className="content-eyebrow">LIVE PREVIEW</p>
              <h2 id="content-preview-heading">
                {previewProject ? 'Project preview' : 'Header image'}
              </h2>
              <p className="content-help">
                Follows what you’re editing. Changes appear here before you
                save.
              </p>
            </div>
            <motion.div
              key={previewProject?.id ?? 'header'}
              initial={reducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: reducedMotion ? 0 : 0.18,
                ease: 'easeOut',
              }}
            >
              {previewProject ? (
                <div className="content-preview-project">
                  <ProjectCard
                    {...projectCardProps({
                      ...previewProject,
                      title: previewProject.title || 'Untitled project',
                      imageUrl: previewImage(previewProject.imageUrl),
                      linkUrl: /^https:\/\//i.test(previewProject.linkUrl)
                        ? previewProject.linkUrl
                        : '',
                      technologies: previewProject.technologies,
                    })}
                  />
                </div>
              ) : (
                <figure className="content-portrait-preview">
                  {content.header.caption && (
                    <figcaption>{content.header.caption}</figcaption>
                  )}
                  <PortraitImage
                    src={previewImage(content.header.imageUrl)}
                    alt={content.header.imageAlt}
                  />
                  <p className="content-preview-name">MARCO D. MOSNA</p>
                </figure>
              )}
            </motion.div>
          </aside>
        </div>
      </main>
    </MotionConfig>
  )
}
