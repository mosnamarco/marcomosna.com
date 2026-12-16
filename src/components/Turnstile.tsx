import { useEffect, useRef, useState } from 'react'

type TurnstileApi = {
  render: (container: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}
let loading: Promise<TurnstileApi> | undefined
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src =
      'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    const fail = () => {
      clearTimeout(timeout)
      script.remove()
      loading = undefined
      reject(new Error('Security verification could not load.'))
    }
    const timeout = setTimeout(fail, 15000)
    script.onerror = fail
    script.onload = () => {
      clearTimeout(timeout)
      if (window.turnstile) resolve(window.turnstile)
      else fail()
    }
    document.head.append(script)
  })
  return loading
}

export default function Turnstile({
  siteKey,
  resetKey,
  onToken,
  action = 'contact-inquiry',
}: {
  siteKey: string
  resetKey: number
  onToken: (token: string) => void
  action?: 'contact-inquiry' | 'admin-login'
}) {
  const container = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    let widget: string | undefined
    let api: TurnstileApi | undefined
    onToken('')
    setError('')
    loadTurnstile()
      .then((loaded) => {
        if (!active || !container.current) return
        api = loaded
        widget = api.render(container.current, {
          sitekey: siteKey,
          action,
          theme: 'light',
          size: 'flexible',
          'response-field': false,
          'refresh-expired': 'auto',
          callback: (token: string) => {
            if (active) {
              setError('')
              onToken(token)
            }
          },
          'expired-callback': () => {
            if (active) onToken('')
          },
          'error-callback': () => {
            if (active) {
              onToken('')
              setError('Security verification failed. Please retry.')
            }
            return true
          },
          'timeout-callback': () => {
            if (active) {
              onToken('')
              setError('Security verification timed out. Please retry.')
            }
          },
        })
      })
      .catch(() => {
        if (active) {
          onToken('')
          setError(
            'Security verification could not load. Check your connection or email us directly.',
          )
        }
      })
    return () => {
      active = false
      if (api && widget !== undefined) api.remove(widget)
    }
  }, [siteKey, resetKey, retry, onToken, action])
  return (
    <div className="inquiry-verification">
      <div ref={container} />
      {error && (
        <>
          <p className="inquiry-error" role="alert">
            {error}
          </p>
          <button type="button" onClick={() => setRetry((value) => value + 1)}>
            Retry verification
          </button>
          {action === 'contact-inquiry' && (
            <p>
              Need help?{' '}
              <a href="mailto:info@marcomosna.com">Email info@marcomosna.com</a>
              .
            </p>
          )}
        </>
      )}
    </div>
  )
}
