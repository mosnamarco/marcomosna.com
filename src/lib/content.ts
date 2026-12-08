import { InputError } from './input-error.ts'

import { isMediaPath } from './media.ts'

export type ContentProject = {
  id: string
  title: string
  summary: string
  contribution: string
  imageUrl: string
  imageAlt: string
  linkLabel: string
  linkUrl: string
  technologies: { name: string; icon: string }[]
}

export type SiteContent = {
  revision: number
  header: { imageUrl: string; imageAlt: string; caption: string }
  projects: ContentProject[]
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new InputError('Content must be an object.')
  return value as Record<string, unknown>
}

function text(value: unknown, label: string, max: number, required = true) {
  if (
    typeof value !== 'string' ||
    value.length > max ||
    (required && !value.trim())
  )
    throw new InputError(
      `${label} ${required ? 'is required and ' : ''}must be at most ${max} characters.`,
    )
  return value.trim()
}

function url(value: unknown, label: string, required = true) {
  const result = text(value, label, 2048, required)
  if (!result) return result
  try {
    const parsed = new URL(result)
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password)
      return result
  } catch {
    // Give malformed and unsafe URLs the same actionable validation message.
  }
  throw new InputError(`${label} must be an HTTPS URL without credentials.`)
}

function imagePath(value: unknown) {
  const result = text(value, 'Image', 100, false)
  if (result && !isMediaPath(result))
    throw new InputError(
      'Upload images using the image picker. External image URLs are no longer supported.',
    )
  return result
}

export function discardExternalImages(content: SiteContent): SiteContent {
  const keepUpload = (value: string) => (isMediaPath(value) ? value : '')
  return {
    ...content,
    header: {
      ...content.header,
      imageUrl: keepUpload(content.header.imageUrl),
    },
    projects: content.projects.map((project) => ({
      ...project,
      imageUrl: keepUpload(project.imageUrl),
      technologies: project.technologies.map((technology) => ({
        ...technology,
        icon: keepUpload(technology.icon),
      })),
    })),
  }
}

export function validateContent(input: unknown): SiteContent {
  const value = record(input)
  if (!Number.isSafeInteger(value.revision) || Number(value.revision) < 0)
    throw new InputError('Invalid content revision. Reload the page.')
  const header = record(value.header)
  if (!Array.isArray(value.projects) || value.projects.length > 50)
    throw new InputError('You can save up to 50 projects.')
  const ids = new Set<string>()
  const projects = value.projects.map((inputProject): ContentProject => {
    const project = record(inputProject)
    const id = text(project.id, 'Project ID', 36)
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        id,
      ) ||
      ids.has(id)
    )
      throw new InputError('Every project must have a unique valid ID.')
    ids.add(id)
    const imageUrl = imagePath(project.imageUrl)
    if (
      !Array.isArray(project.technologies) ||
      project.technologies.length > 20
    )
      throw new InputError('Each project can have up to 20 technologies.')
    const names = new Set<string>()
    const technologies = project.technologies.map((inputTechnology) => {
      const technology = record(inputTechnology)
      const name = text(technology.name, 'Technology name', 80)
      if (names.has(name.toLowerCase()))
        throw new InputError('Use each technology only once per project.')
      names.add(name.toLowerCase())
      return { name, icon: imagePath(technology.icon) }
    })
    return {
      id,
      title: text(project.title, 'Project title', 200),
      summary: text(project.summary, 'Summary', 2000),
      contribution: text(project.contribution, 'Contribution', 4000),
      imageUrl,
      imageAlt: text(
        project.imageAlt,
        'Project image description',
        300,
        !!imageUrl,
      ),
      linkLabel: text(project.linkLabel, 'Link label', 200),
      linkUrl: url(project.linkUrl, 'Project link', false),
      technologies,
    }
  })
  return {
    revision: Number(value.revision),
    header: {
      imageUrl: imagePath(header.imageUrl),
      imageAlt: text(
        header.imageAlt,
        'Header image description',
        300,
        !!header.imageUrl,
      ),
      caption: text(header.caption, 'Header caption', 300, false),
    },
    projects,
  }
}

export function projectCardProps(project: ContentProject) {
  return {
    title: project.title,
    summary: project.summary,
    contribution: project.contribution,
    image: project.imageUrl
      ? { src: project.imageUrl, alt: project.imageAlt }
      : undefined,
    link: { label: project.linkLabel, href: project.linkUrl || undefined },
    technologies: project.technologies,
  }
}
