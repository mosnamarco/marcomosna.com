import type { SiteContent } from './content.ts'

export type ContentSection = 'hero' | 'projects'

export function contentForSection(
  draft: SiteContent,
  saved: SiteContent,
  section: ContentSection,
): SiteContent {
  return {
    ...saved,
    ...(section === 'hero'
      ? { header: draft.header }
      : { projects: draft.projects }),
  }
}

export function mergeSavedSection(
  draft: SiteContent,
  saved: SiteContent,
  section: ContentSection,
): SiteContent {
  return {
    ...draft,
    revision: saved.revision,
    ...(section === 'hero'
      ? { header: saved.header }
      : { projects: saved.projects }),
  }
}
