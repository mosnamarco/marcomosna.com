export const PROJECT_TYPES = [
  'A website from scratch',
  'An internal tool for my business',
  'A prototype ready for real users',
] as const
export type Inquiry = {
  email: string
  projectType: string
  projectDetails: string
  token: string
}
export type InquiryLimit = { key: string; duration: number; max: number }
const minute = 60_000
const day = 86_400_000

export function validateInquiry(value: unknown): Inquiry {
  if (!value || typeof value !== 'object')
    throw new Error('Check the form fields.')
  const input = value as Record<string, unknown>
  const clean = (key: string, max: number) => {
    const field = input[key]
    if (typeof field !== 'string' || field.length > max)
      throw new Error('Check the form fields and message length.')
    return Array.from(field.replace(/\r\n?/g, '\n'))
      .filter(
        (character) =>
          character === '\n' ||
          character === '\t' ||
          (character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127),
      )
      .join('')
      .trim()
  }
  const email = clean('email', 254).toLowerCase()
  // Permit custom and disposable domains, but never multiple recipients or header controls.
  if (
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i.test(
      email,
    ) ||
    email.split('@')[0].length > 64 ||
    email.split('@')[0].endsWith('.') ||
    email
      .split('@')[1]
      ?.split('.')
      .some((label) => label.length > 63) ||
    email.startsWith('.') ||
    email.includes('..')
  )
    throw new Error('Enter a valid email address.')
  const projectType = clean('projectType', 100)
  const projectDetails = clean('projectDetails', 4000)
  const token = clean('token', 2048)
  if (
    !(PROJECT_TYPES as readonly string[]).includes(projectType) ||
    !projectDetails ||
    !token
  )
    throw new Error('Complete the form and security verification.')
  return { email, projectType, projectDetails, token }
}

export function inquiryEmail(
  input: Pick<Inquiry, 'email' | 'projectType' | 'projectDetails'>,
) {
  const details = inquiryDetails(input)
  const introduction =
    'Thank you for contacting us. Here is a copy of your project inquiry.'
  return {
    subject: 'Thank you for contacting us',
    text: `${introduction}\n\n${details.text}`,
    html: `<p>${introduction}</p>${details.html}`,
  }
}

function escape(text: string) {
  return text.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]!,
  )
}

export function ownerInquiryEmail(
  input: Pick<Inquiry, 'projectType' | 'projectDetails'>,
  now = new Date(),
) {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
  return {
    subject: `Inquiry - ${input.projectType} - ${date}`,
    text: `Project type: ${input.projectType}\n\nProject details:\n${input.projectDetails}`,
    html: `<p><strong>Project type:</strong> ${escape(input.projectType)}</p><p><strong>Project details:</strong></p><div style="white-space:pre-wrap">${escape(input.projectDetails)}</div>`,
  }
}

export function inquiryDetails(
  input: Pick<Inquiry, 'email' | 'projectType' | 'projectDetails'>,
) {
  const details = `Project type: ${input.projectType}\nEmail: ${input.email}\n\n${input.projectDetails}`
  return {
    text: `${details
      .split('\n')
      .map((line) => `> ${line}`)
      .join(
        '\n',
      )}\n\nIf you did not submit this inquiry, you can ignore this email.`,
    html: `<blockquote style="border-left:3px solid #ccc;margin:16px 0;padding-left:16px;white-space:pre-wrap">${escape(details)}</blockquote><p>If you did not submit this inquiry, you can ignore this email.</p>`,
  }
}

export async function inquiryKey(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const digest = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(value),
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')
}

function reply(message: string, status: number, retryAfter?: number) {
  return Response.json(
    { message },
    {
      status,
      headers: {
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        ...(retryAfter ? { 'Retry-After': String(retryAfter) } : {}),
      },
    },
  )
}

async function readInput(request: Request) {
  if (!request.headers.get('content-type')?.startsWith('application/json'))
    throw new Error('Use the inquiry form.')
  const reader = request.body?.getReader()
  if (!reader) throw new Error('Complete the inquiry form.')
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (
      let chunk = await reader.read();
      !chunk.done;
      chunk = await reader.read()
    ) {
      size += chunk.value.byteLength
      if (size > 24_000) {
        await reader.cancel()
        throw new Error('The inquiry is too long.')
      }
      chunks.push(chunk.value)
    }
  } finally {
    reader.releaseLock()
  }
  const bytes = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.length
  }
  return validateInquiry(JSON.parse(new TextDecoder().decode(bytes)))
}

export async function handleInquiry(
  request: Request,
  deps: {
    origin: string
    ip: string
    secret: string
    claim: (limits: InquiryLimit[]) => Promise<number>
    verify: (token: string, ip: string, hostname: string) => Promise<boolean>
    send: (input: Inquiry, idempotencyKey: string) => Promise<void>
  },
) {
  if (request.method !== 'POST') return reply('Method not allowed.', 405)
  if (
    request.headers.get('origin') !== deps.origin ||
    new URL(request.url).origin !== deps.origin
  )
    return reply('Submit from this website’s inquiry form.', 403)
  if (!deps.ip || !deps.secret)
    return reply(
      'Inquiries are temporarily unavailable. Please email us instead.',
      503,
    )
  let input: Inquiry
  try {
    input = await readInput(request)
  } catch {
    return reply(
      'Check your email, project type and project details (up to 4,000 characters), then verify again.',
      400,
    )
  }
  try {
    const ip = await inquiryKey(deps.secret, `ip:${deps.ip}`)
    const attempt = await deps.claim([
      { key: 'attempt:global:minute', duration: minute, max: 100 },
      { key: 'attempt:global:day', duration: day, max: 2000 },
      { key: `attempt:ip:${ip}:ten-minutes`, duration: 10 * minute, max: 10 },
      { key: `attempt:ip:${ip}:day`, duration: day, max: 50 },
    ])
    if (attempt)
      return reply(
        'Too many attempts. Please wait before trying again.',
        429,
        attempt,
      )
    if (
      !(await deps.verify(input.token, deps.ip, new URL(deps.origin).hostname))
    )
      return reply(
        'Security verification expired or failed. Please verify again.',
        400,
      )
    const email = await inquiryKey(deps.secret, `email:${input.email}`)
    const token = await inquiryKey(deps.secret, `token:${input.token}`)
    const limited = await deps.claim([
      { key: 'send:global:hour', duration: 60 * minute, max: 50 },
      { key: 'send:global:day', duration: day, max: 200 },
      { key: `send:ip:${ip}:ten-minutes`, duration: 10 * minute, max: 3 },
      { key: `send:ip:${ip}:day`, duration: day, max: 10 },
      { key: `send:email:${email}:ten-minutes`, duration: 10 * minute, max: 1 },
      { key: `send:email:${email}:day`, duration: day, max: 3 },
      { key: `send:token:${token}`, duration: 10 * minute, max: 1 },
    ])
    if (limited)
      return reply(
        'Too many inquiries. Please wait before trying again.',
        429,
        limited,
      )
    await deps.send(input, `inquiry-${token}`)
    return reply('Thank you! Your confirmation email has been sent.', 200)
  } catch {
    return reply(
      'We could not send the confirmation. Please try again later or email us directly.',
      503,
    )
  }
}
