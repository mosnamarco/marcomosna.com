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
  return (
    <article className="project-card">
      <div className="project-preview">
        {image ? (
          <img
            className="project-image"
            src={image.src}
            alt={image.alt}
            width={640}
            height={360}
            loading="lazy"
          />
        ) : (
          <div className="project-image project-placeholder">
            <span>{title}</span>
            <small>Project preview coming soon</small>
          </div>
        )}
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
        <ul className="project-stack" aria-label="Technology stack">
          {technologies.map(({ name, icon }) => (
            <li key={name} title={name}>
              <img
                src={icon}
                alt={name}
                width={22}
                height={22}
                loading="lazy"
              />
            </li>
          ))}
        </ul>
      </div>
      <h3>{title}</h3>
      <p>{summary}</p>
      <p>{contribution}</p>
    </article>
  )
}
