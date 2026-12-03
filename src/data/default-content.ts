import type { ProjectCardProps } from '../components/ProjectCard'
import type { SiteContent } from '../lib/content'

const react = {
  name: 'React',
  icon: '',
}
const typescript = {
  name: 'TypeScript',
  icon: '',
}
const postgres = {
  name: 'PostgreSQL',
  icon: '',
}
const betterAuth = {
  name: 'Better Auth',
  icon: '',
}
const tanstackStart = {
  name: 'TanStack Start',
  icon: '',
}

const projects: ProjectCardProps[] = [
  {
    title: 'SalesThread — AI sales coaching',
    link: { label: 'https://salesthread.ai/', href: 'https://salesthread.ai/' },
    summary:
      'Helps sales teams review calls and track deals across conversations.',
    contribution:
      'Built the MCP server with persistent deal memory, 10 scoring metrics, and cross-call insights.',
    technologies: [tanstackStart, react, typescript, postgres, betterAuth],
  },
  {
    title: 'Morph — Events & community',
    link: { label: 'https://morphglobal.co/', href: 'https://morphglobal.co/' },
    summary:
      'Brings event discovery, registration, and real-world participation together.',
    contribution:
      'Built the platform end-to-end, including Passport check-ins, digital memories, and partner analytics.',
    technologies: [tanstackStart, react, typescript, postgres, betterAuth],
  },
  {
    title: 'Poptastic — Booking integration',
    link: {
      label: 'https://poptasticparties.com/',
      href: 'https://poptasticparties.com/',
    },
    summary:
      'Connects event inquiries to the studio’s client onboarding workflow.',
    contribution:
      'Built custom forms and the data pipeline for installations and grab-and-go orders.',
    technologies: [tanstackStart, react, typescript, postgres, betterAuth],
  },
  {
    title: 'SalesThread App — Sales intelligence',
    link: {
      label: 'https://app.salesthread.ai/',
      href: 'https://app.salesthread.ai/',
    },
    summary:
      'Turns CRM and recorded-call data into AI coaching and deal insights.',
    contribution:
      'Built the full-stack app, transcript processing, an AI chat, and integrations with Fireflies, Fathom, and multiple LLM providers.',
    technologies: [
      {
        name: 'Next.js',
        icon: '',
      },
      react,
      typescript,
      {
        name: 'MongoDB',
        icon: '',
      },
      {
        name: 'Clerk Auth',
        icon: '',
      },
      {
        name: 'Google AI (Gemini)',
        icon: '',
      },
      {
        name: 'Redis',
        icon: '',
      },
      {
        name: 'BullMQ',
        icon: '',
      },
    ],
  },
  {
    title: 'Initiate — Educator matching',
    link: { label: '— PMF | Used for internal demos —' },
    summary:
      'Connects educators with schools based on more than a job listing.',
    contribution:
      'Built the AI matching engine and full-stack experience around profiles, teaching philosophies, and school needs.',
    technologies: [tanstackStart, react, typescript, postgres, betterAuth],
  },
  {
    title: 'Poptastic — Internal operations',
    link: { label: '— internal tool —' },
    summary:
      'Brings event orders, client communication, and delivery planning into one place.',
    contribution:
      'Built the internal platform connecting website inquiries to the team’s day-to-day logistics.',
    technologies: [tanstackStart, react, typescript, postgres, betterAuth],
  },
]

export const defaultContent: SiteContent = {
  revision: 0,
  header: {
    imageUrl: '',
    imageAlt: 'Marco outdoors, wearing a red jacket and black cap',
    caption: '',
  },
  projects: projects.map((project, index) => ({
    id: `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
    title: project.title,
    summary: project.summary,
    contribution: project.contribution,
    imageUrl: project.image?.src ?? '',
    imageAlt: project.image?.alt ?? '',
    linkLabel: project.link.label,
    linkUrl: project.link.href ?? '',
    technologies: project.technologies,
  })),
}
