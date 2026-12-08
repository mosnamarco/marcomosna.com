import { validateContent } from './content.ts'
import { isMediaPath } from './media.ts'
import { checkImageDecodes } from './image-integrity.ts'
import { InputError } from './input-error.ts'
import type { SiteContent } from './content.ts'

export type StagedImage = { file: File; uploaded?: string }

export function mapContentImages(
  content: SiteContent,
  map: (src: string) => string,
): SiteContent {
  return {
    ...content,
    header: { ...content.header, imageUrl: map(content.header.imageUrl) },
    projects: content.projects.map((project) => ({
      ...project,
      imageUrl: map(project.imageUrl),
      technologies: project.technologies.map((technology) => ({
        ...technology,
        icon: map(technology.icon),
      })),
    })),
  }
}

export async function uploadImage(file: File): Promise<string> {
  await checkImageDecodes(file)
  const response = await fetch('/api/media', {
    method: 'POST',
    headers: { 'Content-Type': file.type },
    body: file,
  })
  const result = await response.json()
  if (!response.ok) {
    // Never promote arbitrary response text to a trusted validation message.
    if (response.status === 401)
      throw new InputError('Log in as the admin before uploading.')
    if (response.status === 413)
      throw new InputError('Images must be 5 MB or smaller.')
    if (response.status === 415)
      throw new InputError('Choose a valid PNG, JPEG, WebP or GIF image.')
    throw new Error('Image upload failed. Please try saving again.')
  }
  if (typeof result.src !== 'string' || !isMediaPath(result.src))
    throw new Error('Image upload failed. Please try saving again.')
  return result.src
}

export async function prepareImageSave(
  content: SiteContent,
  staged: Map<string, StagedImage>,
  upload: (file: File) => Promise<string> = uploadImage,
): Promise<SiteContent> {
  const selected = new Set<string>()
  // Validate all fields before making requests, preserving image-required rules.
  validateContent(
    mapContentImages(content, (src) => {
      if (!staged.has(src)) return src
      selected.add(src)
      return '/media/00000000-0000-4000-8000-000000000000.png'
    }),
  )
  for (const src of selected) {
    const image = staged.get(src)!
    if (!image.uploaded) {
      const uploaded = await upload(image.file)
      if (!isMediaPath(uploaded))
        throw new Error('Invalid uploaded image. Please try saving again.')
      image.uploaded = uploaded
    }
  }
  return validateContent(
    mapContentImages(content, (src) => staged.get(src)?.uploaded ?? src),
  )
}
