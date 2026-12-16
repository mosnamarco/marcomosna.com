import { useEffect, useRef, useState } from 'react'
import { Link } from '@tanstack/react-router'
import Turnstile from './Turnstile'
import { PROJECT_TYPES } from '../lib/inquiry'
import {
  getRecommendation,
  initialBalance,
  updateBalance,
} from '../lib/project-balance'
import type { CSSProperties } from 'react'

const sliders = [
  { key: 'scope', label: 'Scope', low: 'Essentials', high: 'More features' },
  { key: 'timeline', label: 'Timeline', low: 'Less time', high: 'More time' },
  { key: 'budget', label: 'Budget', low: 'Lean', high: 'More resources' },
] as const

export default function ContactSection() {
  const [balance, setBalance] = useState(initialBalance)
  const [siteKey, setSiteKey] = useState('')
  const [token, setToken] = useState('')
  const [resetKey, setResetKey] = useState(0)
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState(false)
  const successHeading = useRef<HTMLHeadingElement>(null)
  const inquiryForm = useRef<HTMLFormElement>(null)
  const wasSent = useRef(false)
  const [verificationStarted, setVerificationStarted] = useState(false)
  useEffect(() => {
    if (sent) successHeading.current?.focus()
    else if (wasSent.current)
      inquiryForm.current?.querySelector<HTMLInputElement>('input')?.focus()
    wasSent.current = sent
  }, [sent])
  const [status, setStatus] = useState(
    'Security verification starts when you fill out the form.',
  )
  const [hasError, setHasError] = useState(false)
  const submitting = useRef(false)
  useEffect(() => {
    if (!verificationStarted) return
    setStatus('Loading security verification…')
    const controller = new AbortController()
    fetch('/api/inquiry', {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]),
    })
      .then(async (response) => {
        const result = await response.json()
        if (
          !response.ok ||
          typeof result.siteKey !== 'string' ||
          !result.siteKey
        )
          throw new Error('Not configured')
        setSiteKey(result.siteKey)
        setStatus(
          'Complete the form and security verification to send your inquiry.',
        )
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setHasError(true)
          setStatus(
            'Online inquiries are unavailable. Please use the email below.',
          )
        }
      })
    return () => controller.abort()
  }, [verificationStarted])
  const recommendation = getRecommendation(balance)

  return (
    <section
      id="contact"
      className="preview-contact"
      aria-labelledby="contact-heading"
    >
      <div>
        <p className="preview-kicker">HAVE AN IDEA?</p>
        <h2 id="contact-heading">
          Let’s make
          <br />
          <em>a plan.</em>
        </h2>
        <p className="preview-contact-intro">
          Tell me what you’re working on, what matters most, and the constraints
          you’re working within.
        </p>
        <details className="preview-planner-details">
          <summary>Explore scope, timeline, and budget</summary>
          <div className="project-planner">
            <h3>A clear scope. A realistic plan.</h3>
            <div className="planner-sliders">
              {sliders.map(({ key, label, low, high }) => (
                <div className="planner-control" key={key}>
                  <label htmlFor={`plan-${key}`}>{label}</label>
                  <input
                    id={`plan-${key}`}
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={balance[key]}
                    aria-describedby="planner-help"
                    aria-valuetext={`${balance[key]} out of 100; ${low} to ${high}`}
                    style={
                      { '--range-fill': `${balance[key]}%` } as CSSProperties
                    }
                    onChange={(event) =>
                      setBalance((previous) =>
                        updateBalance(
                          previous,
                          key,
                          Number(event.target.value),
                        ),
                      )
                    }
                  />
                  <div className="range-endpoints" aria-hidden="true">
                    <span>{low}</span>
                    <span>{high}</span>
                  </div>
                </div>
              ))}
            </div>
            <p id="planner-help" className="planner-help">
              Example project balance—not a quote. Sliders adjust together;
              timeline means time available.
            </p>
            <div
              className="planner-result"
              role="status"
              aria-live="polite"
              aria-atomic="true"
            >
              <h4>{recommendation.title}</h4>
              <p>{recommendation.description}</p>
            </div>
          </div>
        </details>
        <p className="preview-contact-intro">
          Prefer email?{' '}
          <a href="mailto:hello@marcomosna.com">hello@marcomosna.com</a>
        </p>
      </div>
      <div className="preview-inquiry">
        {sent ? (
          <div className="inquiry-success animate-entrance-up">
            <h3 ref={successHeading} tabIndex={-1}>
              Thank you for your inquiry!
            </h3>
            <p>Marco will get back to you as soon as possible.</p>
            <p className="inquiry-success-note">
              A confirmation email with your project details is on its way.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatus(
                  'Complete the form and security verification to send your inquiry.',
                )
                setHasError(false)
                setSent(false)
              }}
            >
              Send another inquiry <span aria-hidden="true">→</span>
            </button>
          </div>
        ) : (
          <form
            ref={inquiryForm}
            className="inquiry-form"
            aria-label="Project inquiry"
            aria-describedby="inquiry-status inquiry-error inquiry-privacy"
            aria-busy={pending}
            onFocusCapture={() => setVerificationStarted(true)}
            onSubmit={async (event) => {
              event.preventDefault()
              if (!token || submitting.current) return
              const form = event.currentTarget
              const fields = new FormData(form)
              submitting.current = true
              setPending(true)
              setHasError(false)
              setStatus('Sending your inquiry…')
              try {
                const response = await fetch('/api/inquiry', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    email: fields.get('email'),
                    projectType: fields.get('projectType'),
                    projectDetails: fields.get('projectDetails'),
                    token,
                  }),
                  signal: AbortSignal.timeout(20000),
                })
                const result = await response.json()
                setHasError(!response.ok)
                setStatus(
                  typeof result.message === 'string'
                    ? result.message
                    : 'Unable to send. Please try again later.',
                )
                if (response.ok) {
                  form.reset()
                  setSent(true)
                }
              } catch {
                setHasError(true)
                setStatus(
                  'We could not confirm delivery. Please wait before retrying or email us directly. Your form details are still here.',
                )
              } finally {
                submitting.current = false
                setPending(false)
                setToken('')
                setResetKey((value) => value + 1)
              }
            }}
          >
            <fieldset disabled={pending}>
              <legend>What can I help you build?</legend>
              {PROJECT_TYPES.map((label) => (
                <label className="inquiry-option" key={label}>
                  <input
                    type="radio"
                    name="projectType"
                    value={label}
                    required
                  />
                  <span>{label}</span>
                </label>
              ))}
            </fieldset>
            <label htmlFor="project-details">Tell me about your project</label>
            <textarea
              id="project-details"
              name="projectDetails"
              rows={4}
              maxLength={4000}
              disabled={pending}
              placeholder="Your goal, must-haves, and ideal timeline…"
              required
            />
            <label htmlFor="contact-email">Your email</label>
            <input
              id="contact-email"
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              disabled={pending}
              placeholder="you@example.com"
              required
            />
            <p id="inquiry-privacy">
              Resend delivers a confirmation email with a copy of your inquiry.
              Cloudflare Turnstile helps prevent spam. No AI processing is used.
              Please avoid sensitive information. Read the{' '}
              <Link to="/privacy">Privacy Policy</Link> and{' '}
              <Link to="/legal">Terms of Use</Link>.
            </p>
            {siteKey && (
              <Turnstile
                siteKey={siteKey}
                resetKey={resetKey}
                onToken={setToken}
              />
            )}
            <button
              type="submit"
              disabled={pending || !token}
              aria-describedby="inquiry-status inquiry-error"
            >
              {pending ? 'Sending…' : 'Send inquiry'}{' '}
              <span aria-hidden="true">→</span>
            </button>
            <p id="inquiry-status" role="status" aria-live="polite">
              {!hasError && status}
            </p>
            <p
              id="inquiry-error"
              className={hasError ? 'inquiry-error' : undefined}
              role="alert"
            >
              {hasError && status}
            </p>
            {hasError && (
              <p>
                Need help?{' '}
                <a href="mailto:info@marcomosna.com">
                  Email info@marcomosna.com
                </a>
                .
              </p>
            )}
          </form>
        )}
      </div>
    </section>
  )
}
