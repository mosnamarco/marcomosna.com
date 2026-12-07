import {
  defaultEmailTemplate,
  validateEmailTemplate,
} from './inquiry-template.ts'
import type { EmailTemplate } from './inquiry-template.ts'
import type { PrismaClient } from '../prisma/generated/client.ts'
import type { MediaBucket } from './media.ts'

type TemplateDatabase = Pick<PrismaClient, 'emailTemplate'>
const key = 'inquiry-confirmation'

export class EmailTemplateConflict extends Error {
  constructor() {
    super('Email changed in another tab. Reload before saving again.')
  }
}
export class EmailTemplateMigrationRequired extends Error {
  constructor() {
    super(
      'Apply the email-template database migration before saving. Your edits are still here.',
    )
  }
}
function hasCode(error: unknown, code: string) {
  return (
    !!error &&
    typeof error === 'object' &&
    'code' in error &&
    error.code === code
  )
}

export async function readEmailTemplate(
  database: TemplateDatabase,
  legacyBucket?: MediaBucket,
): Promise<EmailTemplate> {
  try {
    const stored = await database.emailTemplate.findUnique({ where: { key } })
    if (stored) return validateEmailTemplate(stored)
  } catch (error) {
    // Keep confirmations working during an additive migration rollout, without masking outages.
    if (!hasCode(error, 'P2021')) throw error
  }
  const legacy = await legacyBucket?.get('settings/inquiry-email.json')
  if (!legacy) return structuredClone(defaultEmailTemplate)
  if (legacy.size > 700000) {
    await legacy.body.cancel()
    throw new Error('Stored email is too large.')
  }
  const value = (await new Response(legacy.body).json()) as Record<
    string,
    unknown
  >
  // The first save imports legacy content; its R2 ETag is not a database revision.
  return validateEmailTemplate({ ...value, revision: '' })
}

export async function writeEmailTemplate(
  database: TemplateDatabase,
  input: unknown,
): Promise<EmailTemplate> {
  const template = validateEmailTemplate(input)
  const revision = crypto.randomUUID()
  const data = {
    subject: template.subject,
    html: template.html,
    attachments: template.attachments,
    inlineImages: template.inlineImages ?? [],
    revision,
  }
  try {
    if (!template.revision) {
      await database.emailTemplate.create({ data: { key, ...data } })
    } else {
      const result = await database.emailTemplate.updateMany({
        where: { key, revision: template.revision },
        data,
      })
      if (result.count !== 1) throw new EmailTemplateConflict()
    }
    return { ...template, revision }
  } catch (error) {
    if (hasCode(error, 'P2002')) throw new EmailTemplateConflict()
    if (hasCode(error, 'P2021')) throw new EmailTemplateMigrationRequired()
    throw error
  }
}
