const messages = {
  'database.idle': 'Database idle connection failed.',
  'auth.request': 'Admin authentication request failed.',
  'admin.session': 'Admin session request failed.',
  'admin.cleanup': 'Admin database cleanup failed.',
  'content.load': 'Public content could not be loaded.',
  'content.save': 'Content save failed.',
  'content.cleanup': 'Content database cleanup failed.',
  'email.request': 'Email template request failed.',
  'email.cleanup': 'Email template database cleanup failed.',
} as const

// This server-only module accepts event IDs, never raw errors or request data.
export function logServerError(event: keyof typeof messages) {
  // Defense in depth if invoked outside TanStack's server-only import checks.
  if (typeof window !== 'undefined' || !Object.hasOwn(messages, event)) return
  const message = messages[event]
  console.error(message)
  console.table([{ runtime: 'server', level: 'error', event, message }])
}
