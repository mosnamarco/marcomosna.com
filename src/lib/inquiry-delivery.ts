import { Resend } from 'resend'
import { inquiryDetails, inquiryEmail } from './inquiry.ts'
import type { Inquiry } from './inquiry.ts'
import { renderInquiryTemplate } from './inquiry-template.ts'
import type { EmailTemplate } from './inquiry-template.ts'
import { MAX_IMAGE_BYTES } from './media.ts'
import type { MediaBucket } from './media.ts'

export async function verifyInquiryToken(
  secret: string,
  token: string,
  ip: string,
  hostname: string,
  fetcher: typeof fetch = fetch,
  action: 'contact-inquiry' | 'admin-login' = 'contact-inquiry',
) {
  const response = await fetcher(
    'https://challenges.cloudflare.com/turnstile/v0/siteverify',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(10000),
    },
  )
  if (!response.ok) throw new Error('Verification unavailable')
  const result = (await response.json()) as {
    success?: boolean
    hostname?: string
    action?: string
    challenge_ts?: string
  }
  const age = Date.now() - Date.parse(result.challenge_ts ?? '')
  return (
    result.success === true &&
    result.hostname === hostname &&
    result.action === action &&
    Number.isFinite(age) &&
    age >= -60000 &&
    age <= 300000
  )
}

export function createInquirySender(
  apiKey: string,
  from: string,
  options?: {
    bucket: MediaBucket | undefined
    origin: string
    loadTemplate: () => Promise<EmailTemplate>
  },
) {
  const resend = new Resend(apiKey)
  return async (input: Inquiry, idempotencyKey: string) => {
    const template = options ? await options.loadTemplate() : null
    const attachments: { filename: string; content: Buffer }[] = []
    let total = 0
    for (const attachment of template?.attachments ?? []) {
      const image = await options!.bucket?.get(
        attachment.src.slice('/media/'.length),
      )
      if (!image) throw new Error('Email attachment is unavailable')
      if (
        image.size > MAX_IMAGE_BYTES ||
        total + image.size > 10 * 1024 * 1024
      ) {
        await image.body.cancel()
        throw new Error('Email attachments exceed 10 MB in total')
      }
      const bytes = Buffer.from(await new Response(image.body).arrayBuffer())
      total += bytes.length
      if (
        !bytes.length ||
        bytes.length > MAX_IMAGE_BYTES ||
        total > 10 * 1024 * 1024
      )
        throw new Error('Invalid email attachment size')
      attachments.push({ filename: attachment.name, content: bytes })
    }
    const visitor = {
      from,
      to: input.email,
      ...(template
        ? renderInquiryTemplate(template, input, options!.origin)
        : inquiryEmail(input)),
      ...(attachments.length ? { attachments } : {}),
    }
    const details = inquiryDetails(input)
    const results = await Promise.allSettled([
      resend.emails.send(visitor, {
        idempotencyKey,
        signal: AbortSignal.timeout(10000),
      }),
      resend.emails.send(
        {
          from,
          to: 'mmosna.cs@gmail.com',
          replyTo: input.email,
          subject: 'New project inquiry',
          text: `New activity on marcomosna.com: a visitor submitted a project inquiry.\n\n${details.text}`,
          html: `<p>New activity on marcomosna.com: a visitor submitted a project inquiry.</p>${details.html}`,
        },
        {
          idempotencyKey: `${idempotencyKey}-owner`,
          signal: AbortSignal.timeout(10000),
        },
      ),
    ])
    if (
      results.some(
        (result) =>
          result.status === 'rejected' ||
          result.value.error ||
          !result.value.data.id,
      )
    )
      throw new Error('Inquiry emails could not be sent')
  }
}
