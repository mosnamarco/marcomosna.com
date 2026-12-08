import { Resend } from 'resend'

export function createLoginEmailSender(
  apiKey: string | undefined,
  from: string | undefined,
) {
  return async ({ email, url }: { email: string; url: string }) => {
    if (!apiKey?.trim() || !from?.trim())
      throw new Error('Login email is not configured.')
    try {
      const { data, error } = await new Resend(apiKey).emails.send(
        {
          from,
          to: email,
          subject: 'Set your admin password',
          text: `Set or reset your admin password:\n\n${url}\n\nThis link can be used once and expires in 15 minutes. Opening it does not log you in or change your password. After setting your password, log in with your email and password. If you did not request it, ignore this email.`,
        },
        { signal: AbortSignal.timeout(10000) },
      )
      if (error || !data.id) throw new Error('Delivery failed')
    } catch {
      throw new Error('Unable to send the login email. Please try again later.')
    }
  }
}
