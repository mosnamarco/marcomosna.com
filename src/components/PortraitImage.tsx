import FallbackImage from './FallbackImage'

export default function PortraitImage({
  src,
  alt,
}: {
  src: string
  alt: string
}) {
  return (
    <div className="hero-photo">
      <FallbackImage
        src={src}
        alt={alt}
        variant="portrait"
        width={400}
        height={400}
        fetchPriority="high"
        referrerPolicy="no-referrer"
        fallback={
          <div
            className="hero-photo-placeholder"
            role="img"
            aria-label="Portrait unavailable"
          >
            <span aria-hidden="true">Portrait coming soon</span>
          </div>
        }
      />
    </div>
  )
}
