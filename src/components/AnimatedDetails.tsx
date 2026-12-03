import { useState } from 'react'
import { flushSync } from 'react-dom'
import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'

export default function AnimatedDetails({
  label,
  children,
  defaultOpen = false,
  onOpen,
}: {
  label: ReactNode
  children: ReactNode
  defaultOpen?: boolean
  onOpen: () => void
}) {
  const [expanded, setExpanded] = useState(defaultOpen)
  const [closing, setClosing] = useState(false)
  const reducedMotion = useReducedMotion()

  return (
    <details
      open={expanded || closing}
      onToggle={(event) => {
        if (event.currentTarget.open) onOpen()
      }}
      onInvalidCapture={() => {
        // Reveal invalid controls before native validation moves focus to them.
        flushSync(() => {
          setExpanded(true)
          setClosing(false)
        })
      }}
    >
      <summary
        onClick={(event) => {
          event.preventDefault()
          setClosing(expanded && !reducedMotion)
          setExpanded(!expanded)
        }}
      >
        {label}
      </summary>
      <motion.div
        initial={false}
        animate={{
          opacity: expanded ? 1 : 0,
          y: expanded || reducedMotion ? 0 : -8,
        }}
        transition={{ duration: reducedMotion ? 0 : 0.18, ease: 'easeOut' }}
        inert={!expanded}
        onAnimationComplete={() => {
          if (!expanded) setClosing(false)
        }}
      >
        {children}
      </motion.div>
    </details>
  )
}
