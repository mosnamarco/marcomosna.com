import { useEffect } from 'react'
import {
  clearPointerCoordinates,
  setPointerCoordinates,
} from '../lib/pointer-coordinates'

export default function DecorativeBackdrop() {
  useEffect(() => {
    const pointerTracking = window.matchMedia(
      '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
    )
    if (!pointerTracking.matches) return

    const handlePointerMove = (event: PointerEvent) => {
      setPointerCoordinates(document.documentElement.style, event)
    }

    window.addEventListener('pointermove', handlePointerMove)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      clearPointerCoordinates(document.documentElement.style)
    }
  }, [])

  return (
    <>
      <div className="decorative-backdrop" aria-hidden="true" />
      <div className="page-corners" aria-hidden="true">
        <span className="page-corner page-corner-top-left" />
        <span className="page-corner page-corner-top-right" />
        <span className="page-corner page-corner-bottom-left" />
        <span className="page-corner page-corner-bottom-right" />
      </div>
    </>
  )
}
