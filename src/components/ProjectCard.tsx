import FallbackImage from './FallbackImage'
import { ExternalLink } from 'lucide-react'

export type ProjectCardProps = {
  title: string
  summary: string
  contribution: string
  image?: { src: string; alt: string }
  link: { label: string; href?: string }
  technologies: { name: string; icon: string }[]
  variant?: 'default' | 'showcase'
  position?: number
}

export default function ProjectCard({
  title,
  summary,
  contribution,
  image,
  link,
  technologies,
  variant = 'default',
  position,
}: ProjectCardProps) {
  if (variant === 'showcase') {
    return (
      <article className="preview-project">
        <div className="preview-project-visual preview-project-image">
          <FallbackImage src={image?.src ?? ''} variant="project" alt={image?.alt ?? ''} width={1280} height={720} loading="lazy" fallback={<div className="preview-image-placeholder"><span>{title}</span><small>Project preview unavailable</small></div>} />
        </div>
        {position !== undefined && <div className="preview-project-meta"><span>{String(position).padStart(2, '0')} / SELECTED WORK</span></div>}
        <h3>{title}</h3>
        <p>{summary}</p>
        <p>{contribution}</p>
        {technologies.length > 0 && <p className="preview-technologies"><strong>Tools</strong> {technologies.map((technology) => technology.name).join(' · ')}</p>}
        {link.href ? <a className="preview-project-link" href={link.href} target="_blank" rel="noopener noreferrer" aria-label={`${link.label} — ${title} (opens in a new tab)`}>{link.label} <ExternalLink className="preview-icon" size={16} aria-hidden="true" /></a> : <span className="preview-project-link preview-muted">{link.label}</span>}
      </article>
    )
  }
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
