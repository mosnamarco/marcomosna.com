import { useState } from 'react'
import { responsiveImage } from '../lib/media'
import type { ImageVariant } from '../lib/media'
import type { ImgHTMLAttributes, ReactNode } from 'react'

export default function FallbackImage({
  src,
  fallback,
  variant,
  ...props
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'onError' | 'src'> & {
  src: string
  fallback: ReactNode
  variant?: ImageVariant
}) {
  const [failed, setFailed] = useState<string | null>(null)
  const [failedVariant, setFailedVariant] = useState<string | null>(null)
  if (!src || failed === src) return fallback
  const sources =
    variant && failedVariant !== src ? responsiveImage(src, variant) : { src }
  const fail = () => {
    if (sources.src !== src) setFailedVariant(src)
    else setFailed(src)
  }
  return (
    <img
      {...props}
      {...sources}
      srcSet={variant ? sources.srcSet : props.srcSet}
      sizes={variant ? sources.sizes : props.sizes}
      onError={fail}
      ref={(image) => {
        if (image?.complete && image.naturalWidth === 0) fail()
      }}
    />
  )
}
