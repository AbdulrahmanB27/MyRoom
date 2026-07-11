import type { Idea } from '../schema'

/**
 * Prompt-copy helpers — a signature Ideas feature. These generate
 * ready-to-paste prompts from an idea's content for use in any external
 * AI tool. Deliberately not built-in AI (docs/build-plans/PHASE_2_IDEAS_BUILD_PLAN.md).
 */

export interface PromptTemplate {
  id: string
  label: string
  description: string
  build: (idea: Idea) => string
}

function ideaContext(idea: Idea): string {
  const lines = [`Title: ${idea.title}`]
  if (idea.quickNote.trim()) lines.push(`Summary: ${idea.quickNote}`)
  if (idea.details.trim()) lines.push(`Details: ${idea.details}`)
  if (idea.category.trim()) lines.push(`Category: ${idea.category}`)
  if (idea.tags.length > 0) lines.push(`Tags: ${idea.tags.join(', ')}`)
  return lines.join('\n')
}

function template(id: string, label: string, description: string, body: (idea: Idea) => string): PromptTemplate {
  return { id, label, description, build: body }
}

export const promptTemplates: PromptTemplate[] = [
  template('expand', 'Expand this idea', 'Explain it clearly and find directions to explore', (idea) =>
    `Help me expand this idea.\n\n${ideaContext(idea)}\n\nPlease:\n1. explain the idea clearly in your own words\n2. identify missing details or open questions\n3. suggest useful directions to explore\n4. point out risks or weaknesses`),
  template('variations', 'Brainstorm variations', 'Generate alternative takes on the same core', (idea) =>
    `Brainstorm variations of this idea.\n\n${ideaContext(idea)}\n\nPlease generate 8-10 distinct variations: some conservative, some ambitious, some unconventional. For each, one line on what makes it different.`),
  template('risks', 'Find risks', 'Stress-test assumptions and failure modes', (idea) =>
    `Find the risks in this idea.\n\n${ideaContext(idea)}\n\nPlease:\n1. list the assumptions the idea silently makes\n2. identify the most likely failure modes\n3. rate each risk by likelihood and impact\n4. suggest a mitigation for the top three`),
  template('use-cases', 'Find use cases', 'Discover who benefits and when', (idea) =>
    `Find use cases for this idea.\n\n${ideaContext(idea)}\n\nPlease:\n1. list concrete situations where this would be valuable\n2. describe who benefits in each and why\n3. rank the use cases by how underserved they are today`),
  template('project', 'Turn into a project', 'Shape it into something buildable', (idea) =>
    `Turn this idea into a project outline.\n\n${ideaContext(idea)}\n\nPlease produce:\n1. a one-paragraph project pitch\n2. the minimum viable version\n3. required skills, tools, or resources\n4. the first three concrete steps`),
  template('plan', 'Make a step-by-step plan', 'A concrete path from here to done', (idea) =>
    `Make a step-by-step plan for this idea.\n\n${ideaContext(idea)}\n\nPlease produce a numbered plan with clear milestones, an estimate of effort per step, and the single most important next action.`),
  template('simplify', 'Simplify this idea', 'Find the smallest version that still matters', (idea) =>
    `Simplify this idea.\n\n${ideaContext(idea)}\n\nPlease:\n1. restate the core value in one sentence\n2. strip it to the smallest version that still delivers that value\n3. list everything that can be cut without losing the essence`),
  template('challenge', 'Challenge this idea', 'Argue against it honestly', (idea) =>
    `Challenge this idea. Be honest, not polite.\n\n${ideaContext(idea)}\n\nPlease:\n1. make the strongest case against pursuing it\n2. identify who would disagree and why\n3. describe what evidence would change the verdict either way`),
]

export function getPromptTemplate(id: string): PromptTemplate | undefined {
  return promptTemplates.find((t) => t.id === id)
}
