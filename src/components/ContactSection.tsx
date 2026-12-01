import { useState } from 'react'
import { motion } from 'motion/react'
import { Link } from '@tanstack/react-router'
import SectionDivider from './SectionDivider'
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
  const recommendation = getRecommendation(balance)

  return (
    <section
      id="contact"
      className="contact-section"
      aria-labelledby="contact-heading"
    >
      <SectionDivider id="contact-heading">
        <Link to="/" hash="contact">
          want something built?
        </Link>
      </SectionDivider>
      <div className="contact-grid">
        <motion.div
          className="project-planner"
          initial={{ x: -72, opacity: 0 }}
          whileInView={{ x: 0, opacity: 1 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 1, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
        >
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
                      updateBalance(previous, key, Number(event.target.value)),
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
        </motion.div>

        <motion.form
          initial={{ x: 72, opacity: 0 }}
          whileInView={{ x: 0, opacity: 1 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 1, delay: 0.3, ease: [0.22, 1, 0.36, 1] }}
          className="inquiry-form"
          aria-label="Project inquiry"
          aria-describedby="inquiry-status inquiry-privacy"
          onSubmit={(event) => event.preventDefault()}
        >
          <fieldset>
            <legend>What can I help you build?</legend>
            {[
              'A website from scratch',
              'An internal tool for my business',
              'A prototype ready for real users',
            ].map((label) => (
              <label className="inquiry-option" key={label}>
                <input type="radio" name="projectType" value={label} required />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <label htmlFor="project-details">Tell me about your project</label>
          <textarea
            id="project-details"
            name="projectDetails"
            rows={4}
            placeholder="Your goal, must-haves, and ideal timeline…"
            required
          />
          <label htmlFor="contact-email">Your email</label>
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            required
          />
          <p id="inquiry-privacy">
            Planned AI assistance may send inquiry text to external AI providers
            for filtering and responses. I do not train my own models on
            inquiries; provider terms will be disclosed before AI processing is
            enabled. Please avoid sensitive information. Read the{' '}
            <Link to="/privacy">Privacy Policy</Link> and{' '}
            <Link to="/legal">Terms of Use</Link>.
          </p>
          <button type="submit" disabled aria-describedby="inquiry-status">
            Send inquiry <span aria-hidden="true">→</span>
          </button>
          <p id="inquiry-status">
            Online inquiries are coming soon. Please use the email below for
            now.
          </p>
        </motion.form>
      </div>
      <div className="contact-alternative">
        <SectionDivider id="contact-alternative-heading">or</SectionDivider>
        <p>
          Prefer email?{' '}
          <a href="mailto:hello@marcomosna.com">hello@marcomosna.com</a>
        </p>
      </div>
    </section>
  )
}
