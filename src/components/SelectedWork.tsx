import ProjectCard from './ProjectCard'
import { motion } from 'motion/react'
import { Link } from '@tanstack/react-router'
import SectionDivider from './SectionDivider'
import type { ProjectCardProps } from './ProjectCard'

const react = {
  name: 'React',
  icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/react/react-original.svg',
}
const typescript = {
  name: 'TypeScript',
  icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/typescript/typescript-original.svg',
}
const postgres = {
  name: 'PostgreSQL',
  icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/postgresql/postgresql-original.svg',
}
const betterAuth = {
  name: 'Better Auth',
  icon: 'https://cdn.simpleicons.org/betterauth/white',
}
const tanstackStart = {
  name: 'TanStack Start',
  icon: 'https://tanstack.com/images/logos/logo-color-100.png',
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
        icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/nextjs/nextjs-original.svg',
      },
      react,
      typescript,
      {
        name: 'MongoDB',
        icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/mongodb/mongodb-original.svg',
      },
      {
        name: 'Clerk Auth',
        icon: 'https://cdn.simpleicons.org/clerk/white',
      },
      {
        name: 'Google AI (Gemini)',
        icon: 'https://cdn.simpleicons.org/googlegemini',
      },
      {
        name: 'Redis',
        icon: 'https://cdn.jsdelivr.net/gh/devicons/devicon@v2.17.0/icons/redis/redis-original.svg',
      },
      {
        name: 'BullMQ',
        icon: 'https://bullmq.io/favicon.ico',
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

export default function SelectedWork() {
  return (
    <motion.section
      id="work"
      className="selected-work"
      aria-labelledby="work-heading"
      initial={{ y: 72, opacity: 0 }}
      whileInView={{ y: 0, opacity: 1 }}
      viewport={{ once: true, amount: 0.1 }}
      transition={{ duration: 1, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
    >
      <SectionDivider id="work-heading">
        <Link to="/" hash="work">
          selected client work.
        </Link>
      </SectionDivider>
      <div className="project-grid">
        {projects.map((project) => (
          <ProjectCard key={project.title} {...project} />
        ))}
      </div>
    </motion.section>
  )
}
