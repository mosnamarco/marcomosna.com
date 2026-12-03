import { useState } from 'react'
import type { ImgHTMLAttributes, ReactNode } from 'react'

export default function FallbackImage({
  src,
  fallback,
  ...props
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'onError' | 'src'> & {
  src: string
  fallback: ReactNode
}) {
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return fallback
  return (
    <img
      {...props}
      src={src}
      onError={() => setFailed(src)}
      ref={(image) => {
        if (image?.complete && image.naturalWidth === 0) setFailed(src)
      }}
    />
  )
}
