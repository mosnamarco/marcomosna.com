import { Resend } from 'resend'
import type { VerificationSender } from './admin-registration.ts'

export function createVerificationEmailSender(
  apiKey: string | undefined,
  from: string | undefined,
): VerificationSender {
  return async ({ user, url }) => {
    if (!apiKey?.trim() || !from?.trim())
      throw new Error('Verification email is not configured.')
    try {
      const { data, error } = await new Resend(apiKey).emails.send({
        from,
        to: user.email,
        subject: 'Verify your admin account',
        text: `Verify your email to finish creating your admin account:\n\n${url}\n\nThis link expires in 30 minutes. Only follow it if you personally started registration and chose the password. Otherwise ignore this email.`,
      })
      if (error || !data.id) throw new Error('Delivery failed')
    } catch {
      throw new Error('Unable to send the verification email. Please retry.')
    }
  }
}
