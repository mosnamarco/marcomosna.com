import type { PrismaClient } from '../prisma/generated/client'
import { defaultContent } from '../data/default-content'
import { discardExternalImages, validateContent } from './content'
import type { SiteContent } from './content'

export async function readContent(
  database: PrismaClient,
): Promise<SiteContent> {
  return database.$transaction(
    async (tx) => {
      const settings = await tx.siteSettings.findUnique({ where: { id: 1 } })
      if (!settings) return defaultContent
      const projects = await tx.project.findMany({
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
      })
      return validateContent(
        discardExternalImages({
          revision: settings.revision,
          header: {
            imageUrl: settings.imageUrl,
            imageAlt: settings.imageAlt,
            caption: settings.caption,
          },
          projects: projects.map((project) => ({
            ...project,
            technologies:
              project.technologies as SiteContent['projects'][number]['technologies'],
          })),
        }),
      )
    },
    { isolationLevel: 'RepeatableRead' },
  )
}

export class ContentConflict extends Error {}

export async function writeContent(
  database: PrismaClient,
  content: SiteContent,
) {
  try {
    return await database.$transaction(async (tx) => {
      if (content.revision === 0) {
        await tx.siteSettings.create({
          data: { id: 1, ...content.header, revision: 1 },
        })
      } else {
        const updated = await tx.siteSettings.updateMany({
          where: { id: 1, revision: content.revision },
          data: { ...content.header, revision: { increment: 1 } },
        })
        if (updated.count !== 1) throw new ContentConflict()
      }
      // The revision lock makes replacing this small ordered collection atomic across editors.
      await tx.project.deleteMany()
      if (content.projects.length) {
        await tx.project.createMany({
          data: content.projects.map((project, position) => ({
            ...project,
            position,
          })),
        })
      }
      return { ...content, revision: content.revision + 1 }
    })
  } catch (error) {
    if (
      error instanceof ContentConflict ||
      (error &&
        typeof error === 'object' &&
        'code' in error &&
        error.code === 'P2002')
    )
      throw new ContentConflict(
        'Content changed in another tab. Reload before saving again.',
      )
    throw error
  }
}
