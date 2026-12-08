import { env } from 'cloudflare:workers'
import {
  getRequestHeaders,
  getRequestUrl,
  setResponseHeaders,
} from '@tanstack/react-start/server'
import { createDb } from '../prisma/db'
import { createAuth } from './auth'
import { getAdminPageState } from './admin-auth'
import { securityHeaders } from './security-headers'
import {
  EmailTemplateConflict,
  EmailTemplateMigrationRequired,
  readEmailTemplate,
  writeEmailTemplate,
} from './inquiry-template-store'
import { validateEmailTemplate } from './inquiry-template'
import { MAX_IMAGE_BYTES } from './media'
import { logServerError } from './server-logger.server'

export async function manageInquiryTemplate(save?: { input: unknown }) {
  setResponseHeaders(
    new Headers({ ...securityHeaders, 'Cache-Control': 'private, no-store' }),
  )
  const headers = getRequestHeaders()
  if (save && headers.get('origin') !== getRequestUrl().origin)
    return { ok: false as const, message: 'Save from this site’s admin page.' }
  let database: ReturnType<typeof createDb> | undefined
  try {
    database = createDb(env.HYPERDRIVE.connectionString)
    const session = await createAuth(database).api.getSession({
      headers,
      query: { disableCookieCache: true, disableRefresh: true },
    })
    if (
      getAdminPageState(
        session?.user.email,
        process.env.ALLOWED_EMAIL_LOGIN,
        session?.user.emailVerified === true,
      ) !== 'admin'
    )
      return {
        ok: false as const,
        message: 'Log in as the admin to edit email templates.',
      }
    if (!save)
      return {
        ok: true as const,
        template: await readEmailTemplate(database, env.MEDIA_BUCKET),
      }
    let template
    try {
      template = validateEmailTemplate(save.input)
    } catch (error) {
      return {
        ok: false as const,
        message:
          error instanceof Error ? error.message : 'Check the email fields.',
      }
    }
    let total = 0
    for (const attachment of [
      ...template.attachments,
      ...(template.inlineImages ?? []),
    ]) {
      const image = await env.MEDIA_BUCKET?.get(
        attachment.src.slice('/media/'.length),
      )
      if (!image)
        return {
          ok: false as const,
          message: 'An attachment is missing. Upload it again.',
        }
      total += image.size
      await image.body.cancel()
      if (
        !image.size ||
        image.size > MAX_IMAGE_BYTES ||
        total > 10 * 1024 * 1024
      )
        return {
          ok: false as const,
          message: 'Attachments must be at most 5 MB each and 10 MB combined.',
        }
    }
    try {
      return {
        ok: true as const,
        template: await writeEmailTemplate(database, template),
      }
    } catch (error) {
      if (
        error instanceof EmailTemplateConflict ||
        error instanceof EmailTemplateMigrationRequired
      )
        return { ok: false as const, message: error.message }
      throw error
    }
  } catch {
    logServerError('email.request')
    return {
      ok: false as const,
      message:
        'Unable to load or save the email. Check the database and image storage, then try again. Your edits are still here.',
    }
  } finally {
    await database?.$disconnect().catch(() => {
      logServerError('email.cleanup')
    })
  }
}
