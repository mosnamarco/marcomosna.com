export type ProjectBalance = { scope: number; timeline: number; budget: number }

export const initialBalance: ProjectBalance = {
  scope: 25,
  timeline: 40,
  budget: 85,
}

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)))

// Illustrative trade-off: time available + budget = scope + 100, not an estimate.
export function updateBalance(
  previous: ProjectBalance,
  field: keyof ProjectBalance,
  value: number,
): ProjectBalance {
  const next = { ...previous, [field]: clamp(value) }
  if (field === 'scope') {
    next.timeline = Math.max(
      next.scope,
      // Round endpoints so reversing a scope change also reverses its allocation.
      clamp(
        previous.timeline +
          Math.round(next.scope / 2) -
          Math.round(previous.scope / 2),
      ),
    )
    next.budget = 100 + next.scope - next.timeline
  } else {
    const other = field === 'timeline' ? 'budget' : 'timeline'
    next[other] = clamp(100 + next.scope - next[field])
    next.scope = next.timeline + next.budget - 100
  }
  return next
}

export const recommendations = [
  {
    matches: ({ timeline }: ProjectBalance) => timeline <= 30,
    title: 'Focus on the launch.',
    description:
      'Keep the first release small. A shorter timeline needs more budget and fewer must-haves.',
  },
  {
    matches: ({ budget }: ProjectBalance) => budget <= 35,
    title: 'Keep it lean.',
    description:
      'Prioritize one useful workflow, reuse proven tools, and allow more time to deliver it well.',
  },
  {
    matches: ({ scope }: ProjectBalance) => scope <= 35,
    title: 'Start with an MVP.',
    description:
      'Build the essentials, then grow. Test the core idea with real users before adding more.',
  },
  {
    matches: ({ scope, timeline, budget }: ProjectBalance) =>
      scope >= 70 && timeline >= 70 && budget >= 70,
    title: 'Build in clear phases.',
    description:
      'A broad scope needs time and resources. Deliver useful milestones and validate each before expanding.',
  },
  {
    matches: ({ timeline, budget }: ProjectBalance) =>
      budget >= 70 && timeline < 65,
    title: 'Prioritize a focused release.',
    description:
      'Use the available budget to reduce delivery bottlenecks. Keep the critical path short and protect testing time.',
  },
  {
    matches: ({ timeline }: ProjectBalance) => timeline >= 70,
    title: 'Make room to learn.',
    description:
      'Use a flexible timeline for discovery, user feedback, and steady improvements before the next release.',
  },
  {
    matches: () => true,
    title: 'Plan a balanced first release.',
    description:
      'Agree on the must-haves, deliver in milestones, and revisit the plan as you learn.',
  },
]

export function getRecommendation(balance: ProjectBalance) {
  return recommendations.find((recommendation) =>
    recommendation.matches(balance),
  )!
}
