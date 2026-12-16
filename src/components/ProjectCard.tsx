import FallbackImage from './FallbackImage'

export type ProjectCardProps = {
  title: string
  summary: string
  contribution: string
  image?: { src: string; alt: string }
  link: { label: string; href?: string }
  technologies: { name: string; icon: string }[]
}

export default function ProjectCard({
  title,
  summary,
  contribution,
  image,
  link,
  technologies,
}: ProjectCardProps) {
  const technologyList = (
    <ul className="project-stack" aria-label="Technology stack">
      {technologies.map(({ name, icon }) => (
        <li key={name} title={name}>
          <FallbackImage
            src={icon}
            variant="icon"
            alt={name}
            width={22}
            height={22}
            loading="lazy"
            fallback={<span>{name}</span>}
          />
        </li>
      ))}
    </ul>
  )

  return (
    <article className="project-card">
      <div className="project-preview">
        <FallbackImage
          className="project-image"
          src={image?.src ?? ''}
          variant="project"
          alt={image?.alt ?? ''}
          width={640}
          height={360}
          loading="lazy"
          fallback={
            <div className="project-image project-placeholder">
              <span>{title}</span>
              <small>Project preview coming soon</small>
            </div>
          }
        />
        {link.href ? (
          <a
            className="project-link"
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${link.label} — ${title} (opens in a new tab)`}
          >
            {link.label}
          </a>
        ) : (
          <span className="project-link">{link.label}</span>
        )}
        {technologies.length > 0 && (
          <div className="project-desktop-tools">{technologyList}</div>
        )}
      </div>
      {technologies.length > 0 && (
        <details className="project-tools">
          <summary>show tools used</summary>
          {technologyList}
        </details>
      )}
      <h3>{title}</h3>
      <p>{summary}</p>
      <p>{contribution}</p>
    </article>
  )
}
