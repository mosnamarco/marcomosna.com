export function getAuthBaseURL(value: string | undefined, production: boolean) {
  const configuredURL = value?.trim()
  if (!configuredURL && production) {
    throw new Error('BETTER_AUTH_URL must be configured in production.')
  }

  let url: URL
  try {
    url = new URL(configuredURL || 'http://localhost:5173')
  } catch {
    throw new Error('BETTER_AUTH_URL must be a valid absolute URL.')
  }

  const hostname = url.hostname.toLowerCase().replace(/\.$/, '')
  const localhost =
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    /^127\.\d+\.\d+\.\d+$/.test(hostname) ||
    hostname === '[::1]'

  if (
    url.username ||
    url.password ||
    (url.protocol !== 'https:' &&
      !(url.protocol === 'http:' && localhost && !production)) ||
    (production && localhost)
  ) {
    throw new Error(
      'BETTER_AUTH_URL must use HTTPS without credentials; HTTP localhost is allowed only outside production.',
    )
  }

  return url.href
}
