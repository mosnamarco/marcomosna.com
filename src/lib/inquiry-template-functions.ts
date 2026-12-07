import { createServerFn } from '@tanstack/react-start'

export const loadInquiryTemplate = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { manageInquiryTemplate } =
      await import('./inquiry-template-service.server')
    return manageInquiryTemplate()
  },
)

export const saveInquiryTemplate = createServerFn({ method: 'POST' })
  .validator((input: unknown) => input)
  .handler(async ({ data }) => {
    const { manageInquiryTemplate } =
      await import('./inquiry-template-service.server')
    return manageInquiryTemplate({ input: data })
  })
