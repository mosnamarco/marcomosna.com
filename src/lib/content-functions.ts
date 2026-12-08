import { createServerFn } from '@tanstack/react-start'
import type { SiteContent } from './content'

export const getPublicContent = createServerFn({ method: 'GET' }).handler(
  async (): Promise<SiteContent | null> => {
    const { loadPublicContent } = await import('./content-service.server')
    return loadPublicContent()
  },
)

export const saveContent = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { saveAdminContent } = await import('./content-service.server')
    return saveAdminContent(data)
  })
