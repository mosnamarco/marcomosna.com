import { Resend } from 'resend'

export function createLoginEmailSender(
  apiKey: string | undefined,
  from: string | undefined,
) {
  return async ({ email, url }: { email: string; url: string }) => {
    if (!apiKey?.trim() || !from?.trim())
      throw new Error('Login email is not configured.')
    try {
      const { data, error } = await new Resend(apiKey).emails.send({
        from,
        to: email,
        subject: 'Your admin login link',
        text: `Log in to your admin account:\n\n${url}\n\nOpen this link in the browser you want to sign in to, then confirm login. This link can be used once and expires in 15 minutes. If you did not request it, ignore this email.`,
      })
      if (error || !data.id) throw new Error('Delivery failed')
    } catch {
      throw new Error('Unable to send the login email. Please try again later.')
    }
  }
}
