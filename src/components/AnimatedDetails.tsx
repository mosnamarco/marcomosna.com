import { useState } from 'react'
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
  const [initiallyOpen] = useState(defaultOpen)
  return (
    <details
      open={initiallyOpen}
      onToggle={(event) => {
        if (event.currentTarget.open) onOpen()
      }}
      onInvalidCapture={(event) => {
        // Reveal invalid controls before native validation moves focus to them.
        event.currentTarget.open = true
      }}
    >
      <summary>{label}</summary>
      <div className="details-content">{children}</div>
    </details>
  )
}
