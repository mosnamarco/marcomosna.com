export function setPointerCoordinates(
  style: Pick<CSSStyleDeclaration, 'setProperty'>,
  coordinates: Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType'>,
) {
  if (coordinates.pointerType === 'touch') return

  style.setProperty('--pointer-x', `${coordinates.clientX}px`)
  style.setProperty('--pointer-y', `${coordinates.clientY}px`)
}

export function clearPointerCoordinates(
  style: Pick<CSSStyleDeclaration, 'removeProperty'>,
) {
  style.removeProperty('--pointer-x')
  style.removeProperty('--pointer-y')
}
