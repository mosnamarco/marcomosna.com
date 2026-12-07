import sanitizeHtml from 'sanitize-html'
import { isMediaPath } from './media.ts'
import { inquiryDetails } from './inquiry.ts'
import type { Inquiry } from './inquiry.ts'

export type EmailTemplate = {
  revision: string
  subject: string
  html: string
  attachments: { src: string; name: string }[]
  inlineImages?: { src: string; alt: string }[]
}

export const defaultEmailTemplate: EmailTemplate = {
  revision: '',
  subject: 'Thank you for contacting us',
  html: '<p>Thank you for contacting us. Here is a copy of your project inquiry.</p>',
  attachments: [],
  inlineImages: [],
}

// Email-safe body markup only. Never render admin-authored HTML in the admin DOM.
export function cleanEmailHtml(html: string, origin?: string) {
  return sanitizeHtml(html, {
    allowedTags: [
      'p',
      'br',
      'hr',
      'div',
      'span',
      'h1',
      'h2',
      'h3',
      'h4',
      'strong',
      'b',
      'em',
      'i',
      'u',
      's',
      'blockquote',
      'ul',
      'ol',
      'li',
      'a',
      'img',
      'table',
      'thead',
      'tbody',
      'tfoot',
      'tr',
      'td',
      'th',
    ],
    allowedAttributes: {
      '*': ['style'],
      a: ['href', 'title'],
      img: ['src', 'alt', 'width', 'height'],
      table: ['width', 'cellpadding', 'cellspacing', 'border'],
      td: ['width', 'colspan', 'rowspan', 'align', 'valign'],
      th: ['width', 'colspan', 'rowspan', 'align', 'valign'],
    },
    allowedSchemes: ['https', 'mailto'],
    allowedSchemesByTag: { img: ['https'] },
    allowProtocolRelative: false,
    allowedStyles: {
      '*': {
        color: [/^#[0-9a-f]{3,8}$/i, /^[a-z]+$/i, /^rgb\(\d+,\s*\d+,\s*\d+\)$/],
        'background-color': [/^#[0-9a-f]{3,8}$/i, /^[a-z]+$/i],
        'text-align': [/^(left|right|center|justify)$/],
        'font-size': [/^\d+(px|em|rem|%)$/],
        'font-weight': [/^(normal|bold|[1-9]00)$/],
        'font-style': [/^(normal|italic)$/],
        'text-decoration': [/^(none|underline|line-through)$/],
        'line-height': [/^\d+(\.\d+)?(px|em|%)?$/],
        padding: [/^\d+(px|em|%)(\s+\d+(px|em|%)){0,3}$/],
        margin: [/^\d+(px|em|%)(\s+\d+(px|em|%)){0,3}$/],
        width: [/^\d+(px|%)$/],
        'max-width': [/^\d+(px|%)$/],
        height: [/^(auto|\d+px)$/],
        'border-collapse': [/^(collapse|separate)$/],
      },
    },
    transformTags: {
      img: (tagName, attributes) => {
        const src = attributes.src || ''
        if (isMediaPath(src)) {
          if (origin) attributes.src = new URL(src, origin).href
        } else if (!/^https:\/\//i.test(src)) delete attributes.src
        return { tagName, attribs: attributes }
      },
      a: (tagName, attributes) => {
        if (!/^(https:\/\/|mailto:)/i.test(attributes.href || ''))
          delete attributes.href
        return { tagName, attribs: attributes }
      },
    },
  })
}

export function validateEmailTemplate(value: unknown): EmailTemplate {
  if (!value || typeof value !== 'object')
    throw new Error('Check the email fields.')
  const input = value as Record<string, unknown>
  if (
    typeof input.revision !== 'string' ||
    (input.revision !== '' &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        input.revision,
      ))
  )
    throw new Error('Reload the email editor before saving.')
  if (
    typeof input.subject !== 'string' ||
    !input.subject.trim() ||
    input.subject.length > 200 ||
    Array.from(input.subject).some(
      (character) =>
        character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
  )
    throw new Error('Use a subject of 1–200 characters without line breaks.')
  if (
    typeof input.html !== 'string' ||
    !input.html.trim() ||
    input.html.length > 100000
  )
    throw new Error('Email HTML must contain 1–100,000 characters.')
  if (!Array.isArray(input.attachments) || input.attachments.length > 5)
    throw new Error('Attach up to five images.')
  const attachments = input.attachments.map((item: unknown) => {
    if (!item || typeof item !== 'object')
      throw new Error('Invalid attachment.')
    const { src, name } = item as Record<string, unknown>
    if (
      typeof src !== 'string' ||
      !isMediaPath(src) ||
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 120 ||
      Array.from(name).some(
        (character) =>
          character.charCodeAt(0) < 32 ||
          character.charCodeAt(0) === 127 ||
          character === '/' ||
          character === '\\',
      )
    )
      throw new Error('Choose an uploaded image with a valid filename.')
    return { src, name: name.trim() }
  })
  const html = cleanEmailHtml(input.html)
  if (!html.trim()) throw new Error('Add some supported email content.')
  if (html.length > 100000)
    throw new Error('Sanitized email HTML must be at most 100,000 characters.')
  const images = input.inlineImages ?? []
  if (!Array.isArray(images) || images.length + attachments.length > 5)
    throw new Error('Use up to five images in total.')
  const inlineImages = images.map((item: unknown) => {
    if (!item || typeof item !== 'object')
      throw new Error('Invalid inline image.')
    const { src, alt } = item as Record<string, unknown>
    if (
      typeof src !== 'string' ||
      !isMediaPath(src) ||
      typeof alt !== 'string' ||
      !alt.trim() ||
      alt.length > 300
    )
      throw new Error(
        'Choose an uploaded inline image and add a description (up to 300 characters).',
      )
    return { src, alt: alt.trim() }
  })
  return {
    revision: input.revision,
    subject: input.subject.trim(),
    html,
    attachments,
    inlineImages,
  }
}

function escape(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function renderEmailImages(
  images: { src: string; alt: string }[],
  origin?: string,
) {
  return images
    .map(
      (image) =>
        `<p><img src="${escape(origin ? new URL(image.src, origin).href : image.src)}" alt="${escape(image.alt)}" style="max-width:100%;height:auto"></p>`,
    )
    .join('')
}

export function renderInquiryTemplate(
  template: EmailTemplate,
  input: Pick<Inquiry, 'email' | 'projectType' | 'projectDetails'>,
  origin: string,
) {
  const checked = validateEmailTemplate(template)
  const details = inquiryDetails(input)
  const html =
    cleanEmailHtml(checked.html, origin) +
    renderEmailImages(checked.inlineImages ?? [], origin)
  const parts: string[] = []
  const links: string[] = []
  sanitizeHtml(html, {
    allowedTags: [],
    allowedAttributes: {},
    onOpenTag: (name, attributes) => {
      if (name === 'a') links.push(attributes.href || '')
      if (name === 'img' && attributes.alt) parts.push(escape(attributes.alt))
      if (name === 'br') parts.push('\n')
    },
    onCloseTag: (name) => {
      if (name === 'a') {
        const href = links.pop()
        if (href) parts.push(` (${escape(href)})`)
      }
      if (/^(p|div|h[1-4]|li|tr)$/.test(name)) parts.push('\n')
    },
    textFilter: (text) => {
      parts.push(text)
      return text
    },
  })
  const plain = parts
    .join('')
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
  return {
    subject: checked.subject,
    html: `${html}${details.html}`,
    text: `${plain}\n\n${details.text}`,
  }
}
