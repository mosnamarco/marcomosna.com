import { useState } from 'react'

export default function PortraitImage({
  src,
  alt,
}: {
  src: string
  alt: string
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null)

  return (
    <div className="hero-photo">
      {!src || failedSource === src ? (
        <div
          className="hero-photo-placeholder"
          role="img"
          aria-label="Portrait unavailable"
        >
          <span aria-hidden="true">Portrait coming soon</span>
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          width={400}
          height={400}
          fetchPriority="high"
          referrerPolicy="no-referrer"
          onError={() => setFailedSource(src)}
          ref={(image) => {
            // An image can fail before hydration attaches the error handler.
            if (image?.complete && image.naturalWidth === 0)
              setFailedSource(src)
          }}
        />
      )}
    </div>
  )
}
